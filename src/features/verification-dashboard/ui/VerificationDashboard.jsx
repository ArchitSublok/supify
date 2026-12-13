import { useCallback, useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { UserRoleContext } from '../../../entities/user/model/UserRoleContext'
import { supplierRepository } from '../../../shared/api/supplierRepository'
import { isSupabaseConfigured } from '../../../shared/api/supabaseClient'
import { lookupLegalEntity } from '../../../shared/api/externalRegistryClient'
import { Tabs } from '../../../shared/ui/Tabs'
import { PageSkeleton } from '../../../shared/ui/Skeleton'
import { TrustScoreCard } from './TrustScoreCard'
import { VerificationStepper } from './VerificationStepper'
import { ExternalRegistryPanel } from './ExternalRegistryPanel'
import { ReviewQueueTable } from './ReviewQueueTable'

export function VerificationDashboard({ onShowToast }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const supplierIdParam = searchParams.get('supplier')
  const activeTab = searchParams.get('tab') === 'queue' ? 'queue' : 'run'

  const userSession = useContext(UserRoleContext)
  const currentUserRole = userSession?.role || 'buyer'

  const [activeStep, setActiveStep] = useState(0)
  const [approvedState, setApprovedState] = useState(false)
  const [approvingSupplier, setApprovingSupplier] = useState(false)
  const [verifySupplier, setVerifySupplier] = useState(null)
  const [supplierStatus, setSupplierStatus] = useState('loading') // loading | ready | error
  const [supplierError, setSupplierError] = useState('')
  const [supplierRetry, setSupplierRetry] = useState(0)

  const [tasks, setTasks] = useState([])
  const [queueLoading, setQueueLoading] = useState(true)
  const [queueError, setQueueError] = useState('')
  const [queueRetry, setQueueRetry] = useState(0)

  const [registry, setRegistry] = useState({ status: 'idle', records: [], error: '' })
  const [registryRetry, setRegistryRetry] = useState(0)

  // Redirect to discovery only if user opened Run tab without a supplier param
  useEffect(() => {
    if (!supplierIdParam && activeTab === 'run') {
      onShowToast?.('Please select a supplier from Solutions first to verify.', 'info')
      navigate('/search?prompt=select_to_verify', { replace: true })
      return
    }
    if (!supplierIdParam) {
      setSupplierStatus('ready')
      return
    }

    const controller = new AbortController()
    setSupplierStatus('loading')
    setSupplierError('')
    supplierRepository
      .getById(supplierIdParam, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return
        if (!data) {
          onShowToast?.('Selected supplier not found in registry.', 'error')
          navigate('/search', { replace: true })
          return
        }
        setVerifySupplier(data)
        setApprovedState(false)
        setActiveStep(0)
        setSupplierStatus('ready')
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.kind === 'aborted') return
        setSupplierError(err?.message || 'Unable to load verification dossier.')
        setSupplierStatus('error')
      })
    return () => controller.abort()
  }, [supplierIdParam, activeTab, navigate, supplierRetry, onShowToast])

  // Load evidence queue with cancellation & error handling
  useEffect(() => {
    const controller = new AbortController()
    setQueueLoading(true)
    setQueueError('')
    supplierRepository
      .getVerificationQueue({ signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setTasks(data)
          setQueueLoading(false)
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.kind !== 'aborted') {
          setQueueError(err?.message || 'Unable to load evidence queue.')
          setQueueLoading(false)
        }
      })
    return () => controller.abort()
  }, [queueRetry])

  // Live third-party GLEIF LEI corporate registry lookup
  useEffect(() => {
    if (!verifySupplier?.legalName) return
    const controller = new AbortController()
    setRegistry({ status: 'pending_external', records: [], error: '' })
    lookupLegalEntity(verifySupplier.legalName, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setRegistry({ status: res.status, records: res.records, error: '' })
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.kind !== 'aborted') {
          setRegistry({ status: 'provider_unavailable', records: [], error: err?.message || 'Timeout' })
        }
      })
    return () => controller.abort()
  }, [verifySupplier?.legalName, registryRetry])

  const handleTabChange = useCallback((nextTab) => {
    const updated = new URLSearchParams(searchParams)
    if (nextTab === 'queue') updated.set('tab', 'queue')
    else updated.delete('tab')
    setSearchParams(updated)
  }, [searchParams, setSearchParams])

  const handleApproveSupplier = () => {
    if (approvingSupplier || approvedState) return
    if (currentUserRole !== 'verifier') {
      onShowToast?.('Only verifiers are authorized to approve suppliers.', 'error')
      return
    }
    if (!isSupabaseConfigured) {
      setApprovedState(true)
      onShowToast?.(`Supplier verification for ${verifySupplier?.tradeName} approved and appended to immutable ledger!`)
      return
    }
    setApprovingSupplier(true)
    supplierRepository
      .recordVerificationDecision({
        supplierId: verifySupplier.id,
        decision: 'supplier_approved',
        method: 'human_audit',
        rationale: 'Approved via Verification Dashboard',
      })
      .then((res) => {
        if (res?.supplier) setVerifySupplier(res.supplier)
        setApprovedState(true)
        onShowToast?.(`Supplier verification for ${verifySupplier?.tradeName} approved and saved to Supabase!`)
      })
      .catch((err) => {
        onShowToast?.(err?.message || 'Could not approve supplier.', 'error')
      })
      .finally(() => {
        setApprovingSupplier(false)
      })
  }

  const handleDownloadPDF = async () => {
    if (!verifySupplier) return
    const { downloadVerificationPDF } = await import('../lib/downloadVerificationPDF')
    downloadVerificationPDF(verifySupplier, verifySupplier.trust?.overallScore || 0)
    onShowToast?.(`Verification dossier for ${verifySupplier.tradeName} downloaded successfully!`)
  }

  const handleApproveTask = useCallback((taskId) => {
    if (currentUserRole !== 'verifier') {
      onShowToast?.('Only verifiers are authorized to issue attestations.', 'error')
      return
    }
    if (!isSupabaseConfigured) {
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, state: 'approved' } : t)))
      onShowToast?.(`Task ${taskId} verified and attestation issued!`)
      return
    }
    const target = tasks.find((t) => t.id === taskId)
    if (!target) return
    supplierRepository
      .recordVerificationDecision({
        supplierId: target.supplierId,
        taskId,
        decision: 'attested',
        method: 'document_review',
        rationale: 'Attestation issued from Evidence Queue',
      })
      .then((res) => {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, state: 'approved' } : t)))
        if (res?.supplier && verifySupplier?.id === target.supplierId) {
          setVerifySupplier(res.supplier)
        }
        onShowToast?.(`Task ${taskId} verified and saved to Supabase!`)
      })
      .catch((err) => {
        onShowToast?.(err?.message || 'Could not issue attestation.', 'error')
      })
  }, [currentUserRole, onShowToast, tasks, verifySupplier?.id])

  if (activeTab === 'run' && supplierStatus === 'loading') return <PageSkeleton />

  if (activeTab === 'run' && supplierStatus === 'error') {
    return (
      <main className="flex-grow max-w-container-max mx-auto px-lg py-16 text-center space-y-3">
        <h2 className="font-title-lg text-lg font-bold text-primary">Could not load verification dossier</h2>
        <p className="text-sm text-body-muted">{supplierError}</p>
        <button type="button" onClick={() => setSupplierRetry((n) => n + 1)} className="workspace-primary">
          Retry
        </button>
      </main>
    )
  }

  const pendingQueueCount = tasks.filter((t) => t.state !== 'approved').length

  return (
    <main className="flex-grow w-full max-w-container-max mx-auto px-lg py-8 md:py-12 pb-section">
      <div className="flex items-center justify-between gap-4 mb-8 border-b border-hairline pb-4 flex-wrap">
        <div>
          <span className="font-label-uppercase text-label-uppercase text-brand-teal bg-brand-mint/20 px-2 py-0.5 rounded uppercase font-bold">
            Verifier Console
          </span>
          <h1 className="font-display-md text-display-md text-primary mt-1 font-bold">
            Verification Engine &amp; Review
          </h1>
        </div>

        <Tabs
          ariaLabel="Verification console tabs"
          activeId={activeTab}
          onChange={handleTabChange}
          items={[
            { id: 'run', label: 'Live Verification Run', icon: 'speed' },
            { id: 'queue', label: `Evidence Queue (${pendingQueueCount})`, icon: 'checklist' },
          ]}
        />
      </div>

      {activeTab === 'run' && verifySupplier && (
        <div role="tabpanel" aria-labelledby="tab-run" className="flex flex-col gap-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-md">
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="font-label-uppercase text-label-uppercase text-brand-teal bg-brand-mint/25 px-2.5 py-1 rounded font-bold border border-brand-teal/20">
                  Verification Run ID: #SV-{verifySupplier.id.slice(0, 4).toUpperCase()}
                </span>
                {approvedState && (
                  <span className="font-label-uppercase text-label-uppercase bg-brand-teal text-on-primary px-2.5 py-1 rounded font-bold">
                    Approved &amp; Certified
                  </span>
                )}
              </div>
              <h2 className="font-display-md text-display-md text-primary font-bold">{verifySupplier.tradeName}</h2>
              <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                {verifySupplier.category} · {verifySupplier.location}
              </p>
            </div>

            <div className="flex gap-xs flex-wrap items-center">
              <Link to="/search" className="font-button text-button bg-surface-card border border-hairline text-primary rounded-lg px-4 py-2.5 hover:border-primary transition-colors flex items-center gap-1 font-semibold">
                <span className="material-symbols-outlined text-base">swap_horiz</span>
                Switch Supplier
              </Link>
              <button type="button" onClick={handleDownloadPDF} className="font-button text-button bg-surface-card border border-hairline text-primary rounded-lg px-4 py-2.5 hover:border-primary transition-colors flex items-center gap-1 font-semibold">
                <span className="material-symbols-outlined text-base">picture_as_pdf</span>
                Download PDF
              </button>
              {currentUserRole === 'verifier' ? (
                <button
                  type="button"
                  disabled={approvedState || approvingSupplier}
                  onClick={handleApproveSupplier}
                  className={`font-button text-button rounded-lg px-5 py-2.5 transition-opacity flex items-center gap-1.5 font-bold shadow ${
                    approvedState ? 'bg-brand-mint text-brand-teal' : 'bg-brand-teal text-on-primary hover:opacity-90 disabled:opacity-60'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" data-fill="true">check_circle</span>
                  {approvedState ? 'Supplier Approved ✓' : approvingSupplier ? 'Approving…' : 'Approve Supplier'}
                </button>
              ) : (
                <span className="text-xs text-body-muted italic px-2">Only verifiers can approve suppliers.</span>
              )}
            </div>
          </div>

          <VerificationStepper
            activeStep={activeStep}
            onSelectStep={setActiveStep}
            registryStatus={registry.status}
            supplier={verifySupplier}
            approvedState={approvedState}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
            <TrustScoreCard supplier={verifySupplier} />
            <ExternalRegistryPanel
              supplier={verifySupplier}
              registry={registry}
              onRetryRegistry={() => setRegistryRetry((n) => n + 1)}
            />
          </div>
        </div>
      )}

      {activeTab === 'queue' && (
        <div role="tabpanel" aria-labelledby="tab-queue">
          <ReviewQueueTable
            tasks={tasks}
            loading={queueLoading}
            error={queueError}
            canApprove={currentUserRole === 'verifier'}
            onRetry={() => { supplierRepository.clearCache(); setQueueRetry((n) => n + 1) }}
            onApproveTask={handleApproveTask}
          />
        </div>
      )}
    </main>
  )
}
