import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ClaimRow } from '../../../entities/claim/ui/ClaimRow'
import { TrustBand } from '../../../entities/trust/ui/TrustBand'
import { supplierRepository } from '../../../shared/api/supplierRepository'
import { isSupabaseConfigured } from '../../../shared/api/supabaseClient'
import { PageSkeleton } from '../../../shared/ui/Skeleton'

const DECISIONS = [
  { key: 'needs_more_info', label: 'Request more info', copy: 'The supplier has been asked for additional evidence.' },
  { key: 'rejected', label: 'Reject claim', copy: 'The claim has been marked as not established.' },
  { key: 'attested', label: 'Attest', copy: 'An attestation has been proposed from the reviewed evidence.' },
]

export function VerificationTaskDetail() {
  const { taskId } = useParams()
  const [task, setTask] = useState(null)
  const [status, setStatus] = useState('loading')
  const [retryToken, setRetryToken] = useState(0)
  const [decision, setDecision] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [decisionError, setDecisionError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    setDecision(null)
    supplierRepository
      .getVerificationTask(taskId, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        setTask(result)
        setStatus(result ? 'ready' : 'missing')
      })
      .catch(() => { if (!controller.signal.aborted) setStatus('error') })
    return () => controller.abort()
  }, [taskId, retryToken])

  if (status === 'loading') return <PageSkeleton />

  if (status === 'error') {
    return (
      <main className="flex-grow max-w-container-max mx-auto px-lg py-16 text-center space-y-3">
        <h2 className="font-title-lg text-lg font-bold text-primary">Could not load this review task</h2>
        <button type="button" className="workspace-primary" onClick={() => setRetryToken((t) => t + 1)}>Try again</button>
      </main>
    )
  }

  if (status === 'missing' || !task) {
    return (
      <main className="flex-grow max-w-container-max mx-auto px-lg py-16 text-center space-y-3">
        <h2 className="font-title-lg text-lg font-bold text-primary">No such review task</h2>
        <Link className="workspace-primary" to="/verification?tab=queue">Back to queue</Link>
      </main>
    )
  }

  const claim = task.supplier?.claims.find((entry) => entry.key === task.claimKey)
  const chosen = DECISIONS.find((option) => option.key === decision)

  const handleRecordDecision = async (option) => {
    setDecisionError('')
    if (!isSupabaseConfigured) {
      setDecision(option.key)
      return
    }
    setSubmitting(true)
    try {
      const res = await supplierRepository.recordVerificationDecision({
        supplierId: task.supplierId,
        taskId: task.id,
        decision: option.key,
        method: 'document_review',
        rationale: option.copy,
      })
      if (res?.supplier) {
        setTask((prev) => (prev ? { ...prev, supplier: res.supplier } : prev))
      }
      setDecision(option.key)
    } catch (err) {
      setDecisionError(err?.message || 'Could not save decision.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex-grow w-full max-w-container-max mx-auto px-lg py-8 md:py-12 space-y-6">
      <Link className="inline-flex items-center gap-1 text-xs font-bold text-brand-teal hover:underline" to="/verification?tab=queue">
        ← Back to queue
      </Link>

      <section className="bg-surface-card border border-hairline rounded-2xl p-6 flex flex-wrap justify-between items-center gap-4">
        <div>
          <p className="text-xs font-bold uppercase text-brand-teal">{task.id} · {task.supplier?.category}</p>
          <h1 className="font-display-md text-2xl font-bold text-primary">{task.claimLabel}</h1>
          <p className="text-xs text-body-muted">{task.supplier?.legalName}</p>
        </div>
        {task.supplier?.trust && <TrustBand trust={task.supplier.trust} compact />}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="grid grid-cols-3 gap-4 bg-surface-card border border-hairline rounded-xl p-4 text-xs">
            <div><span className="text-body-muted block">Assigned to</span><strong>{task.assignedTo}</strong></div>
            <div><span className="text-body-muted block">Priority</span><strong>{task.priority}</strong></div>
            <div><span className="text-body-muted block">SLA</span><strong>{task.sla}</strong></div>
          </div>
          {claim && <ClaimRow claim={claim} />}
        </div>

        <aside className="lg:col-span-4 bg-surface-card border border-hairline rounded-xl p-5 space-y-4">
          {chosen ? (
            <div role="status" className="space-y-2 text-xs">
              <strong className="text-sm text-brand-teal block">Decision recorded</strong>
              <p className="text-on-surface-variant">{chosen.copy} Waiting for append-only ledger confirmation.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase text-body-muted">Reviewer decision</p>
              {decisionError && (
                <p role="alert" className="text-xs text-brand-coral bg-brand-coral/10 border border-brand-coral/30 rounded-lg p-2.5">
                  {decisionError}
                </p>
              )}
              <div className="flex flex-col gap-2">
                {DECISIONS.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    disabled={submitting}
                    className={option.key === 'attested' ? 'workspace-primary' : 'workspace-secondary'}
                    onClick={() => handleRecordDecision(option)}
                  >
                    {submitting ? 'Saving…' : option.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  )
}
