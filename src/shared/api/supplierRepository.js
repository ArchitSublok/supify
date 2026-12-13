import { workspaceRepository } from './workspaceRepository.js'
import { fetchJson, sleep } from './httpClient'
import { isSupabaseConfigured, supabase } from './supabaseClient'
import { env } from '../config/env'
import { toSupplier, toVerificationTask } from '../../entities/supplier/model/adapter'

const SUPPLIERS_URL = `${env.API_BASE_URL}/data/suppliers.json`
const TASKS_URL = `${env.API_BASE_URL}/data/verification-tasks.json`

let suppliersPromise = null
let tasksPromise = null
const insertedSuppliersByKey = new Map()

async function fetchSuppliersFromSource() {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('suppliers')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) throw new Error(error.message || 'Failed to load suppliers from Supabase.')
    return data || []
  }
  return fetchJson(SUPPLIERS_URL)
}

async function fetchTasksFromSource() {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('verification_tasks')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) throw new Error(error.message || 'Failed to load verification queue from Supabase.')
    return data || []
  }
  return fetchJson(TASKS_URL)
}

async function loadSuppliers(signal) {
  if (env.SIMULATED_LATENCY_MS > 0) await sleep(env.SIMULATED_LATENCY_MS, signal)
  if (!suppliersPromise) {
    suppliersPromise = fetchSuppliersFromSource().catch((err) => {
      suppliersPromise = null
      throw err
    })
  }
  return suppliersPromise
}

async function loadTasks(signal) {
  if (env.SIMULATED_LATENCY_MS > 0) await sleep(env.SIMULATED_LATENCY_MS, signal)
  if (!tasksPromise) {
    tasksPromise = fetchTasksFromSource().catch((err) => {
      tasksPromise = null
      throw err
    })
  }
  return tasksPromise
}

function findSupplierWire(supplierWires, supplierId) {
  return supplierWires.find((supplier) => supplier.id === supplierId)
}

function slugify(text, idempotencyKey = '') {
  const base = String(text || 'supplier')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  const suffix = idempotencyKey
    ? String(idempotencyKey).replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 8)
    : crypto.randomUUID().replace(/-/g, '').slice(0, 8)
  return `${base || 'supplier'}-${suffix}`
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

  async submitWorkspace(payload, options = {}) {
    if (!isSupabaseConfigured || !supabase) {
      return workspaceRepository.submitWorkspace(payload, options)
    }

    const { idempotencyKey = '', signal } = options
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }

    const { data: authData, error: authError } = await supabase.auth.getUser()
    const user = authData?.user
    if (authError || !user) {
      throw new Error('Please log in with a Supplier account before submitting your profile.')
    }

    const values = payload.values || {}
    const evidence = payload.evidence || []
    const supplierId = (idempotencyKey && insertedSuppliersByKey.get(idempotencyKey))
      || slugify(values.tradeName || values.legalName, idempotencyKey)
    const today = new Date().toISOString().slice(0, 10)
    const location = values.location || ''
    const region = /\b(india|in)\b/i.test(location) ? 'India' : 'Global'

    const claims = [
      {
        key: 'gst_registration',
        label: 'GST registration',
        value: values.gstNumber || 'Submitted',
        state: 'under_review',
        method: 'self_declared',
        verified_at: null,
        valid_until: null,
        evidence_count: evidence.length,
        evidence: evidence.map((item) => ({
          kind: 'document',
          label: item.name,
          issued_on: today,
        })),
      },
      {
        key: 'quality_management',
        label: 'Quality management process',
        value: values.qualityProcess || 'Self-declared process',
        state: 'submitted',
        method: 'self_declared',
        verified_at: null,
        valid_until: null,
        evidence_count: 0,
        evidence: [],
      },
    ]

    if (!idempotencyKey || !insertedSuppliersByKey.has(idempotencyKey)) {
      const { error: insertError } = await supabase.from('suppliers').insert({
        id: supplierId,
        owner_id: user.id,
        legal_name: values.legalName,
        trade_name: values.tradeName || values.legalName,
        location,
        region,
        category: values.category,
        description: values.qualityProcess || 'Self-declared supplier awaiting independent verification.',
        capacity: values.capacity,
        moq: values.moq,
        lead_time: values.leadTime,
        claims,
      })

      if (insertError && !(idempotencyKey && insertError.code === '23505')) {
        if (insertError.code === '42501') {
          throw new Error('Only accounts with the Supplier role can submit a supplier profile.')
        }
        throw new Error(insertError.message || 'Could not save supplier to Supabase.')
      }

      if (idempotencyKey) insertedSuppliersByKey.set(idempotencyKey, supplierId)
    }

    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }

    const taskId = idempotencyKey ? `VT-${idempotencyKey}` : `VT-${crypto.randomUUID()}`
    const { error: taskError } = await supabase.from('verification_tasks').insert({
      id: taskId,
      supplier_id: supplierId,
      claim_key: 'gst_registration',
      claim_label: 'GST registration',
      state: 'queued',
      priority: 'High',
      assigned_to: 'Unassigned',
      sla: 'Due today',
      evidence_count: evidence.length,
    })

    if (taskError && !(idempotencyKey && taskError.code === '23505')) {
      throw new Error(taskError.message || 'Supplier saved, but queueing the verification task failed.')
    }

    if (idempotencyKey) insertedSuppliersByKey.delete(idempotencyKey)
    this.clearCache()
    return {
      id: supplierId,
      status: 'submitted',
      submittedAt: new Date().toISOString(),
    }
  },

  async recordVerificationDecision({
    supplierId,
    taskId = null,
    decision,
    method = 'human_audit',
    rationale = '',
  }) {
    if (!isSupabaseConfigured || !supabase) {
      return { ok: true, localOnly: true }
    }

    const { data: authData, error: authError } = await supabase.auth.getUser()
    const user = authData?.user
    if (authError || !user) {
      throw new Error('Please log in with a Verifier account to record verification decisions.')
    }

    const { error } = await supabase.from('verification_decisions').insert({
      supplier_id: supplierId,
      task_id: taskId,
      verifier_id: user.id,
      decision,
      method,
      rationale,
    })

    if (error) {
      if (error.code === '42501') {
        throw new Error('Only Verifier accounts are authorized by the database to record decisions.')
      }
      throw new Error(error.message || 'Could not record verification decision.')
    }

    this.clearCache()
    const supplier = await this.getById(supplierId)
    return { ok: true, supplier }
  },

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
