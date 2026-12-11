import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ClaimRow } from '../../../entities/claim/ui/ClaimRow'
import { TrustPanel } from '../../../entities/trust/ui/TrustPanel'
import { supplierRepository } from '../../../shared/api/supplierRepository'
import { lookupCountryMetadata } from '../../../shared/api/externalRegistryClient'
import { Modal } from '../../../shared/ui/Modal'
import { ProfileSkeleton } from '../../../shared/ui/Skeleton'

const SHORTLIST_KEY = 'supify-shortlist'

function readShortlist() {
  try {
    return JSON.parse(localStorage.getItem(SHORTLIST_KEY)) || []
  } catch {
    return []
  }
}

export function SupplierProfile({ supplierId: propSupplierId = null, onBack = null, onShowToast = null, onOpenVerification = null }) {
  const params = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const supplierId = propSupplierId || params.supplierId

  const [supplier, setSupplier] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | missing | error
  const [errorMessage, setErrorMessage] = useState('')
  const [retryToken, setRetryToken] = useState(0)
  const [selectedClaim, setSelectedClaim] = useState(null)
  const [shortlist, setShortlist] = useState(readShortlist)

  // Live third-party jurisdiction metadata (REST Countries API)
  const [jurisdiction, setJurisdiction] = useState({ status: 'idle', data: null, error: null })
  const [jurisdictionRetry, setJurisdictionRetry] = useState(0)

  const activeClaimKey = searchParams.get('claim')

  useEffect(() => {
    if (!supplierId) return
    const controller = new AbortController()
    setStatus('loading')
    setErrorMessage('')
    supplierRepository
      .getById(supplierId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return
        setSupplier(data)
        setStatus(data ? 'ready' : 'missing')
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.kind === 'aborted') return
        setSupplier(null)
        setErrorMessage(err?.message || 'Unable to load supplier ledger.')
        setStatus('error')
      })
    return () => controller.abort()
  }, [supplierId, retryToken])

  useEffect(() => {
    if (!supplier?.location) return
    const controller = new AbortController()
    setJurisdiction({ status: 'pending_external', data: null, error: null })
    lookupCountryMetadata(supplier.location, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setJurisdiction({ status: data ? 'success' : 'empty', data, error: null })
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.kind !== 'aborted') {
          setJurisdiction({ status: 'provider_unavailable', data: null, error: err?.message || 'External lookup unavailable.' })
        }
      })
    return () => controller.abort()
  }, [supplier?.location, jurisdictionRetry])

  if (status === 'loading') return <ProfileSkeleton />

  if (status === 'error') {
    return (
      <main className="flex-grow max-w-container-max mx-auto px-lg py-16 flex flex-col items-center justify-center text-center gap-3">
        <span className="material-symbols-outlined text-5xl text-error">error_outline</span>
        <h2 className="font-title-lg text-title-lg text-primary font-bold">Could Not Load Supplier Record</h2>
        <p className="text-body-muted max-w-md">{errorMessage}</p>
        <button
          type="button"
          onClick={() => { supplierRepository.clearCache(); setRetryToken((t) => t + 1) }}
          className="font-button text-button bg-primary text-on-primary px-5 py-2.5 rounded-lg font-bold"
        >
          Retry
        </button>
      </main>
    )
  }

  if (status === 'missing' || !supplier) {
    return (
      <main className="flex-grow max-w-container-max mx-auto px-lg py-16 flex flex-col items-center justify-center text-center gap-3">
        <span className="material-symbols-outlined text-5xl text-brand-coral">error_outline</span>
        <h2 className="font-title-lg text-title-lg text-primary font-bold">Supplier Record Not Found</h2>
        <p className="text-body-muted">We could not locate this supplier in the ledger.</p>
        <Link to="/search" className="font-button text-button bg-primary text-on-primary px-5 py-2.5 rounded-lg font-bold">
          ← Back to Search
        </Link>
      </main>
    )
  }

  const isShortlisted = shortlist.includes(supplier.id)

  const handleToggleShortlist = () => {
    const next = isShortlisted ? shortlist.filter((id) => id !== supplier.id) : [...shortlist, supplier.id]
    setShortlist(next)
    try { localStorage.setItem(SHORTLIST_KEY, JSON.stringify(next)) } catch {}
    onShowToast?.(isShortlisted ? 'Removed from shortlist.' : 'Added to your sourcing shortlist!')
  }

  const handleToggleClaim = (claimKey) => {
    const updated = new URLSearchParams(searchParams)
    if (activeClaimKey === claimKey) updated.delete('claim')
    else updated.set('claim', claimKey)
    setSearchParams(updated)
  }

  return (
    <main className="flex-grow w-full max-w-container-max mx-auto px-lg py-8 md:py-12 flex flex-col gap-8">
      {onBack ? (
        <button type="button" onClick={onBack} className="font-button text-button text-primary hover:text-brand-teal transition-colors flex items-center gap-1 w-fit font-semibold">
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          Back to search
        </button>
      ) : (
        <Link to="/search" className="font-button text-button text-primary hover:text-brand-teal transition-colors flex items-center gap-1 w-fit font-semibold">
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          Back to search
        </Link>
      )}

      {/* Profile Header */}
      <section className="bg-surface-card border border-hairline rounded-2xl p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm">
        <div className="flex items-start md:items-center gap-5">
          <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-brand-teal text-on-primary flex items-center justify-center font-display-md text-display-md font-bold shadow-sm flex-shrink-0">
            {supplier.avatarInitial || supplier.tradeName?.[0] || 'S'}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="font-label-uppercase text-label-uppercase bg-surface text-primary border border-hairline px-2.5 py-0.5 rounded font-bold">
                {supplier.category}
              </span>
              <span className="text-xs text-body-muted font-medium flex items-center gap-1">
                <span className="material-symbols-outlined text-xs">location_on</span>
                {supplier.location}
              </span>
            </div>
            <h1 className="font-display-md text-display-md text-primary font-bold">{supplier.tradeName}</h1>
            <p className="text-xs text-body-muted font-mono mt-0.5 break-words">{supplier.legalName}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 w-full md:w-auto">
          <button
            type="button"
            onClick={handleToggleShortlist}
            className={`font-button text-button px-5 py-2.5 rounded-lg border transition-all flex items-center gap-1.5 font-bold shadow-sm ${
              isShortlisted ? 'bg-brand-pink text-white border-brand-pink' : 'bg-background border-hairline text-primary hover:bg-surface-variant'
            }`}
          >
            <span className="material-symbols-outlined text-base" data-fill={isShortlisted ? 'true' : 'false'}>bookmark</span>
            {isShortlisted ? 'Shortlisted' : 'Add to Shortlist'}
          </button>
          <Link
            to={`/verification?supplier=${supplier.id}`}
            onClick={onOpenVerification ? (e) => { e.preventDefault(); onOpenVerification(supplier.id) } : undefined}
            className="font-button text-button bg-primary text-on-primary px-5 py-2.5 rounded-lg hover:opacity-90 transition-opacity font-bold shadow-sm flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-base">verified</span>
            View Verification Run
          </Link>
        </div>
      </section>

      {/* Main Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 flex flex-col gap-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-5 bg-surface-card border border-hairline rounded-xl shadow-sm">
            <div className="flex flex-col gap-1">
              <span className="text-label-uppercase font-label-uppercase text-body-muted">Production Capacity</span>
              <strong className="font-body-md text-body-md text-primary font-bold">{supplier.capacity}</strong>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-label-uppercase font-label-uppercase text-body-muted">Minimum Order</span>
              <strong className="font-body-md text-body-md text-primary font-bold">{supplier.moq}</strong>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-label-uppercase font-label-uppercase text-body-muted">Lead Time</span>
              <strong className="font-body-md text-body-md text-primary font-bold">{supplier.leadTime}</strong>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-label-uppercase font-label-uppercase text-body-muted">Rating Score</span>
              <div className="flex items-center gap-1">
                <span className="material-symbols-outlined text-brand-ochre text-base" data-fill="true">star</span>
                <strong className="font-body-md text-body-md text-primary font-bold">{supplier.rating || 4.5}</strong>
                <span className="text-xs text-body-muted">({supplier.reviewsCount || 0})</span>
              </div>
            </div>
          </div>

          <div className="p-6 bg-surface-card border border-hairline rounded-xl">
            <h3 className="font-title-md text-title-md text-primary font-bold mb-2">About this Facility</h3>
            <p className="text-body-md text-on-surface-variant leading-relaxed">{supplier.description}</p>
          </div>

          <section className="flex flex-col gap-4">
            <div className="flex justify-between items-end gap-4 border-b border-hairline pb-3">
              <div>
                <span className="font-label-uppercase text-label-uppercase text-brand-teal font-bold block mb-1">Verifiable Claim Ledger</span>
                <h2 className="font-title-lg text-title-lg text-primary font-bold">What this supplier has asserted</h2>
              </div>
              <span className="text-xs text-body-muted hidden sm:inline">Every claim shows method, date, and evidence</span>
            </div>
            <div className="flex flex-col gap-3">
              {supplier.claims.map((claim) => (
                <ClaimRow
                  key={claim.key}
                  claim={claim}
                  isOpen={activeClaimKey === claim.key}
                  onToggle={() => handleToggleClaim(claim.key)}
                  onOpenEvidence={(c) => setSelectedClaim(c)}
                />
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Trust Panel + Live Third-Party Jurisdiction Card */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <TrustPanel trust={supplier.trust} />

          <section className="p-5 bg-surface-card border border-hairline rounded-xl flex flex-col gap-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-primary text-sm flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-brand-teal">public</span>
                Jurisdiction Registry
              </span>
              <span className="text-[10px] uppercase font-semibold text-body-muted">REST Countries API</span>
            </div>

            {jurisdiction.status === 'pending_external' && (
              <p role="status" className="text-body-muted flex items-center gap-2">
                <span className="material-symbols-outlined text-sm animate-spin">progress_activity</span>
                Checking operating jurisdiction externally…
              </p>
            )}
            {jurisdiction.status === 'success' && jurisdiction.data && (
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div><dt className="text-body-muted">Country</dt><dd className="font-semibold text-primary">{jurisdiction.data.name} ({jurisdiction.data.code})</dd></div>
                <div><dt className="text-body-muted">Region</dt><dd className="font-semibold text-primary">{jurisdiction.data.region}</dd></div>
                <div><dt className="text-body-muted">Currency</dt><dd className="font-semibold text-primary">{jurisdiction.data.currencies.join(', ') || '—'}</dd></div>
                <div><dt className="text-body-muted">Timezone</dt><dd className="font-semibold text-primary">{jurisdiction.data.timezone}</dd></div>
              </dl>
            )}
            {jurisdiction.status === 'provider_unavailable' && (
              <div role="status" className="space-y-2 text-body-muted">
                <p>External jurisdiction service unavailable (not a supplier fault).</p>
                <button type="button" onClick={() => setJurisdictionRetry((n) => n + 1)} className="workspace-text-button">
                  Retry lookup
                </button>
              </div>
            )}
          </section>

          <div className="p-5 bg-surface-card border border-hairline rounded-xl flex flex-col gap-2 text-xs text-on-surface-variant">
            <div className="flex items-center gap-2 font-bold text-primary text-sm">
              <span className="material-symbols-outlined text-base text-brand-teal" data-fill="true">verified_user</span>
              <span>The Asymmetry Razor Guarantee</span>
            </div>
            <p>
              All verified badges represent active, independent evidence checks. Self-declared claims are never presented as established facts.
            </p>
          </div>
        </div>
      </section>

      {/* Shared Accessible Modal for Evidence Inspection */}
      <Modal
        isOpen={Boolean(selectedClaim)}
        onClose={() => setSelectedClaim(null)}
        title={selectedClaim?.label || 'Evidence Inspector'}
      >
        {selectedClaim && (
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <span className="text-xs font-bold text-body-muted block mb-1 uppercase">Asserted Value</span>
              <p className="font-semibold text-primary p-2.5 bg-surface rounded-lg border border-hairline font-mono text-xs">
                {selectedClaim.value}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 bg-surface rounded border border-hairline">
                <span className="text-body-muted block">Verification Method</span>
                <span className="font-bold text-primary">{selectedClaim.methodLabel}</span>
              </div>
              <div className="p-2.5 bg-surface rounded border border-hairline">
                <span className="text-body-muted block">Evidence Items</span>
                <span className="font-bold text-primary">{selectedClaim.evidenceCount} item(s)</span>
              </div>
            </div>
            <div className="flex justify-end pt-3 border-t border-hairline">
              <button type="button" onClick={() => setSelectedClaim(null)} className="workspace-primary">
                Close Inspector
              </button>
            </div>
          </div>
        )}
      </Modal>
    </main>
  )
}
