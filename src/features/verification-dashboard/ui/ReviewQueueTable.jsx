import { useCallback, useState } from 'react'
import { Modal } from '../../../shared/ui/Modal'
import { useInfiniteScroll } from '../../../shared/hooks/useInfiniteScroll'

const BATCH_SIZE = 4

export function ReviewQueueTable({ tasks, loading, error, canApprove = false, onRetry, onApproveTask }) {
  const [selectedTask, setSelectedTask] = useState(null)
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE)

  const hasMore = visibleCount < tasks.length
  const loadMore = useCallback(() => setVisibleCount((n) => n + BATCH_SIZE), [])
  const sentinelRef = useInfiniteScroll({ hasMore, loading, onLoadMore: loadMore })

  if (loading) {
    return (
      <div role="status" className="bg-surface-card border border-hairline rounded-xl p-8 text-center text-sm text-body-muted motion-safe:animate-pulse">
        Loading evidence review queue…
      </div>
    )
  }

  if (error) {
    return (
      <div role="alert" className="bg-surface-card border border-error/40 rounded-xl p-8 text-center space-y-3">
        <p className="text-sm font-bold text-primary">Could not load evidence queue</p>
        <p className="text-xs text-body-muted">{error}</p>
        <button type="button" onClick={onRetry} className="workspace-primary">Retry Queue</button>
      </div>
    )
  }

  const visibleTasks = tasks.slice(0, visibleCount)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <div>
          <h2 className="font-title-lg text-title-lg text-primary font-bold">Evidence Review Queue</h2>
          <p className="text-body-muted text-sm">
            Trained verifiers review submitted artifacts to produce time-bounded domain attestations.
          </p>
        </div>
        <span className="text-xs bg-brand-ochre/20 text-primary font-bold px-3 py-1 rounded-full border border-brand-ochre/40">
          {tasks.filter((t) => t.state === 'in_review').length} In Review · {tasks.filter((t) => t.state === 'queued').length} Queued
        </span>
      </div>

      <div className="bg-surface-card border border-hairline rounded-xl overflow-hidden shadow-sm">
        <div className="grid grid-cols-12 gap-3 p-4 bg-surface-strong text-xs font-bold text-body-muted uppercase tracking-wider border-b border-hairline">
          <span className="col-span-4">Supplier &amp; Claim</span>
          <span className="col-span-3">Evidence</span>
          <span className="col-span-2">Task State</span>
          <span className="col-span-2">Assigned &amp; SLA</span>
          <span className="col-span-1 text-right">Action</span>
        </div>

        <div className="divide-y divide-hairline">
          {visibleTasks.map((task) => (
            <div key={task.id} className="grid grid-cols-12 gap-3 p-4 items-center hover:bg-surface-variant transition-colors text-sm">
              <div className="col-span-4 flex flex-col">
                <span className="font-bold text-primary">{task.supplier?.tradeName || 'Supplier'}</span>
                <span className="text-xs text-on-surface-variant font-medium">{task.claimLabel}</span>
                <span className="text-[11px] text-body-muted font-mono">{task.id}</span>
              </div>
              <div className="col-span-3 text-xs text-body-muted">
                {task.evidenceCount || 0} file(s) attached
              </div>
              <div className="col-span-2">
                <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
                  task.state === 'approved' ? 'bg-brand-mint text-brand-teal'
                    : task.state === 'in_review' ? 'bg-brand-ochre/25 text-primary border border-brand-ochre/30'
                    : task.state === 'escalated' ? 'bg-error/10 text-error border border-error/30'
                    : 'bg-surface text-body-muted border border-hairline'
                }`}>
                  {task.state === 'approved' ? '✓ Approved' : task.state.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="col-span-2 flex flex-col text-xs">
                <span className="font-semibold text-primary">{task.assignedTo}</span>
                <span className="text-body-muted">{task.sla}</span>
              </div>
              <div className="col-span-1 text-right">
                {task.state !== 'approved' ? (
                  <button
                    type="button"
                    onClick={() => setSelectedTask(task)}
                    className="font-button text-button text-xs bg-primary text-on-primary px-3 py-1.5 rounded-lg hover:opacity-90 font-bold shadow-sm whitespace-nowrap"
                  >
                    Review
                  </button>
                ) : (
                  <span className="text-xs text-brand-teal font-bold">Done</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="text-center">
          <button type="button" onClick={loadMore} className="workspace-secondary">
            Load more tasks ({tasks.length - visibleCount} remaining)
          </button>
        </div>
      )}

      <Modal
        isOpen={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title={selectedTask ? `${selectedTask.id} — ${selectedTask.supplier?.tradeName || 'Supplier'}` : 'Review Task'}
      >
        {selectedTask && (
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <span className="text-xs font-bold text-body-muted block mb-1 uppercase">Claim Asserted</span>
              <p className="font-semibold text-primary">{selectedTask.claimLabel}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 bg-surface rounded border border-hairline">
                <span className="text-body-muted block">Priority</span>
                <span className="font-bold text-primary">{selectedTask.priority}</span>
              </div>
              <div className="p-2.5 bg-surface rounded border border-hairline">
                <span className="text-body-muted block">SLA Target</span>
                <span className="font-bold text-primary">{selectedTask.sla}</span>
              </div>
            </div>
            <div className="flex justify-end items-center gap-3 pt-3 border-t border-hairline">
              <button type="button" onClick={() => setSelectedTask(null)} className="workspace-secondary">
                Cancel
              </button>
              {canApprove ? (
                <button
                  type="button"
                  onClick={() => {
                    onApproveTask(selectedTask.id)
                    setSelectedTask(null)
                  }}
                  className="font-button text-button px-5 py-2.5 rounded-lg bg-brand-teal text-on-primary hover:opacity-90 font-bold shadow"
                >
                  Issue Attestation (Approve)
                </button>
              ) : (
                <span className="text-xs text-body-muted italic">Only verifiers can issue attestations.</span>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
