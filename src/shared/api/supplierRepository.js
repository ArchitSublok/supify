import { workspaceRepository } from './workspaceRepository.js'
import { fetchJson } from './httpClient'
import { env } from '../config/env'
import { toSupplier, toVerificationTask } from '../../entities/supplier/model/adapter'

const SUPPLIERS_URL = `${env.API_BASE_URL}/data/suppliers.json`
const TASKS_URL = `${env.API_BASE_URL}/data/verification-tasks.json`

let suppliersPromise = null
let tasksPromise = null

function delay(ms, signal) {
  if (!ms || ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const onAbort = () => { clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }
    const id = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function loadSuppliers(signal) {
  if (env.SIMULATED_LATENCY_MS > 0) await delay(env.SIMULATED_LATENCY_MS, signal)
  if (!suppliersPromise) {
    suppliersPromise = fetchJson(SUPPLIERS_URL).catch((err) => {
      suppliersPromise = null
      throw err
    })
  }
  return suppliersPromise
}

async function loadTasks(signal) {
  if (env.SIMULATED_LATENCY_MS > 0) await delay(env.SIMULATED_LATENCY_MS, signal)
  if (!tasksPromise) {
    tasksPromise = fetchJson(TASKS_URL).catch((err) => {
      tasksPromise = null
      throw err
    })
  }
  return tasksPromise
}

function findSupplierWire(supplierWires, supplierId) {
  return supplierWires.find((supplier) => supplier.id === supplierId)
}

function filterAndSort(supplierWires, filters = {}) {
  const query = (filters.query || '').trim().toLowerCase()
  const band = filters.band || ''
  const region = filters.region || ''
  const industry = filters.industry || ''
  const certs = filters.certs || ''
  const leadMax = Number(filters.leadMax) || 0
  const sortBy = filters.sortBy || 'relevance'

  const rows = supplierWires.filter((s) => {
    const claimsStr = (s.claims || []).map((c) => `${c.label} ${c.value}`).join(' ')
    const haystack = `${s.legal_name} ${s.trade_name} ${s.category} ${s.location} ${s.description || ''} ${s.region || ''} ${claimsStr}`.toLowerCase()
    return (
      (!query || haystack.includes(query)) &&
      (!band || s.trust?.band === band) &&
      (!region || region === 'All Regions' || s.region === region || s.location.toLowerCase().includes(region.toLowerCase())) &&
      (!industry || industry === 'All Industries' || s.category.toLowerCase().includes(industry.toLowerCase())) &&
      (!certs || (s.claims || []).some((c) => c.key.includes(certs) || c.label.toLowerCase().includes(certs.replace('_', ' ')))) &&
      (!leadMax || (parseInt(s.lead_time, 10) || 999) <= leadMax)
    )
  })

  if (sortBy === 'rating') rows.sort((a, b) => (b.rating || 0) - (a.rating || 0))
  else if (sortBy === 'leadTime') rows.sort((a, b) => (parseInt(a.lead_time, 10) || 999) - (parseInt(b.lead_time, 10) || 999))
  else if (sortBy === 'moq') {
    const toNum = (str) => parseInt((str || '').replace(/[^0-9]/g, ''), 10) || 999999
    rows.sort((a, b) => toNum(a.moq) - toNum(b.moq))
  }

  return rows.map(toSupplier)
}

export const supplierRepository = {
  configureDemo: (options) => workspaceRepository.configureDemo(options),
  getWorkspaceDraft: (options) => workspaceRepository.getWorkspaceDraft(options),
  saveWorkspaceDraft: (draft, options) => workspaceRepository.saveWorkspaceDraft(draft, options),
  resetWorkspaceDraft: (options) => workspaceRepository.resetWorkspaceDraft(options),
  uploadEvidence: (file, options) => workspaceRepository.uploadEvidence(file, options),
  submitWorkspace: (payload, options) => workspaceRepository.submitWorkspace(payload, options),

  clearCache() {
    suppliersPromise = null
    tasksPromise = null
  },

  prefetch() {
    loadSuppliers().catch(() => {})
  },

  async search(filters = {}, { signal } = {}) {
    return filterAndSort(await loadSuppliers(signal), filters)
  },

  async searchPage(filters = {}, { signal } = {}) {
    const all = await this.search(filters, { signal })
    const pageSize = Math.max(1, Number(filters.pageSize) || 6)
    const total = all.length
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const page = Math.min(Math.max(1, Number(filters.page) || 1), totalPages)
    const start = (page - 1) * pageSize
    return { items: all.slice(start, start + pageSize), total, page, pageSize, totalPages }
  },

  async getById(supplierId, { signal } = {}) {
    const wire = findSupplierWire(await loadSuppliers(signal), supplierId)
    return wire ? toSupplier(wire) : null
  },

  async getVerificationQueue({ signal } = {}) {
    const [taskWires, supplierWires] = await Promise.all([loadTasks(signal), loadSuppliers(signal)])
    return taskWires.map((t) => toVerificationTask(t, findSupplierWire(supplierWires, t.supplier_id)))
  },

  async getVerificationTask(taskId, { signal } = {}) {
    const [taskWires, supplierWires] = await Promise.all([loadTasks(signal), loadSuppliers(signal)])
    const taskWire = taskWires.find((t) => t.id === taskId)
    return taskWire ? toVerificationTask(taskWire, findSupplierWire(supplierWires, taskWire.supplier_id)) : null
  },
}
