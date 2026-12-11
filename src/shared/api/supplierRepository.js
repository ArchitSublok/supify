import { SupplierRepository } from './contract'
import { workspaceRepository } from './workspaceRepository.js'
import { fetchJson } from './httpClient'
import { env } from '../config/env'
import { toSupplier, toVerificationTask } from '../../entities/supplier/model/adapter'

const SUPPLIERS_URL = `${env.API_BASE_URL}/data/suppliers.json`
const TASKS_URL = `${env.API_BASE_URL}/data/verification-tasks.json`

let suppliersCache = null
let tasksCache = null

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
  if (!suppliersCache) {
    suppliersCache = await fetchJson(SUPPLIERS_URL, { signal })
  }
  return suppliersCache
}

async function loadTasks(signal) {
  if (env.SIMULATED_LATENCY_MS > 0) await delay(env.SIMULATED_LATENCY_MS, signal)
  if (!tasksCache) {
    tasksCache = await fetchJson(TASKS_URL, { signal })
  }
  return tasksCache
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

  const rows = supplierWires.filter((supplier) => {
    const claimsStr = (supplier.claims || []).map((c) => `${c.label} ${c.value}`).join(' ')
    const haystack = `${supplier.legal_name} ${supplier.trade_name} ${supplier.category} ${supplier.location} ${supplier.description || ''} ${supplier.region || ''} ${claimsStr}`.toLowerCase()

    const matchesQuery = !query || haystack.includes(query)
    const matchesBand = !band || supplier.trust?.band === band
    const matchesRegion = !region || region === 'All Regions' || supplier.region === region || supplier.location.toLowerCase().includes(region.toLowerCase())
    const matchesIndustry = !industry || industry === 'All Industries' || supplier.category.toLowerCase().includes(industry.toLowerCase())
    const matchesCerts = !certs || (supplier.claims || []).some((c) => c.key.includes(certs) || c.label.toLowerCase().includes(certs.replace('_', ' ')))
    const matchesLead = !leadMax || (parseInt(supplier.lead_time, 10) || 999) <= leadMax

    return matchesQuery && matchesBand && matchesRegion && matchesIndustry && matchesCerts && matchesLead
  })

  if (sortBy === 'rating') {
    rows.sort((a, b) => (b.rating || 0) - (a.rating || 0))
  } else if (sortBy === 'leadTime') {
    rows.sort((a, b) => (parseInt(a.lead_time, 10) || 999) - (parseInt(b.lead_time, 10) || 999))
  } else if (sortBy === 'moq') {
    const toNum = (str) => parseInt((str || '').replace(/[^0-9]/g, ''), 10) || 999999
    rows.sort((a, b) => toNum(a.moq) - toNum(b.moq))
  }

  return rows.map(toSupplier)
}

class FixtureSupplierRepository extends SupplierRepository {
  configureDemo(options) { workspaceRepository.configureDemo(options) }
  getWorkspaceDraft(options) { return workspaceRepository.getWorkspaceDraft(options) }
  saveWorkspaceDraft(draft, options) { return workspaceRepository.saveWorkspaceDraft(draft, options) }
  resetWorkspaceDraft(options) { return workspaceRepository.resetWorkspaceDraft(options) }
  uploadEvidence(file, options) { return workspaceRepository.uploadEvidence(file, options) }
  submitWorkspace(payload, options) { return workspaceRepository.submitWorkspace(payload, options) }

  clearCache() {
    suppliersCache = null
    tasksCache = null
  }

  async search(filters = {}, { signal } = {}) {
    const supplierWires = await loadSuppliers(signal)
    return filterAndSort(supplierWires, filters)
  }

  async searchPage(filters = {}, { signal } = {}) {
    const all = await this.search(filters, { signal })
    const pageSize = Math.max(1, Number(filters.pageSize) || 6)
    const total = all.length
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const page = Math.min(Math.max(1, Number(filters.page) || 1), totalPages)
    const start = (page - 1) * pageSize
    return { items: all.slice(start, start + pageSize), total, page, pageSize, totalPages }
  }

  async getById(supplierId, { signal } = {}) {
    const supplierWires = await loadSuppliers(signal)
    const wire = findSupplierWire(supplierWires, supplierId)
    return wire ? toSupplier(wire) : null
  }

  async getVerificationQueue({ signal } = {}) {
    const [taskWires, supplierWires] = await Promise.all([loadTasks(signal), loadSuppliers(signal)])
    return taskWires.map((taskWire) =>
      toVerificationTask(taskWire, findSupplierWire(supplierWires, taskWire.supplier_id)),
    )
  }

  async getVerificationTask(taskId, { signal } = {}) {
    const [taskWires, supplierWires] = await Promise.all([loadTasks(signal), loadSuppliers(signal)])
    const taskWire = taskWires.find((task) => task.id === taskId)
    return taskWire ? toVerificationTask(taskWire, findSupplierWire(supplierWires, taskWire.supplier_id)) : null
  }
}

export const supplierRepository = new FixtureSupplierRepository()
