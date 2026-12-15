import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { TrustBand } from '../../../entities/trust/ui/TrustBand'
import { supplierRepository } from '../../../shared/api/supplierRepository'
import { useDebounce } from '../../../shared/hooks/useDebounce'

const SPEC_ROWS = [
  {
    label: 'Trust Band & Rating',
    render: (s, { bestRating } = {}) => (
      <>
        <div className="flex items-center gap-1.5 font-bold text-primary">
          <span className="material-symbols-outlined text-brand-ochre text-sm" data-fill="true">star</span>
          <span>{s.rating || 4.5} / 5</span>
          <span className="text-body-muted font-normal text-[11px]">({s.reviewsCount || 0} reviews)</span>
          {bestRating != null && (s.rating || 4.5) === bestRating && (
            <span className="ml-auto px-1.5 py-0.5 rounded bg-brand-mint/30 text-brand-teal text-[10px] font-bold">Top</span>
          )}
        </div>
        <span className="text-[11px] text-body-muted mt-1 block">Method: {s.trust?.methodLabel || 'Self-declared'}</span>
      </>
    ),
  },
  { label: 'Core Category', striped: true, render: (s) => <span className="font-semibold text-primary">{s.category}</span> },
  {
    label: 'Operating Location',
    render: (s) => (
      <>
        <span className="font-medium text-primary">{s.location}</span>
        <span className="block text-[11px] text-body-muted uppercase tracking-wider mt-0.5">Region: {s.region || 'Global'}</span>
      </>
    ),
  },
  {
    label: 'Production Lead Time',
    striped: true,
    render: (s) => <span className="px-2.5 py-1 bg-surface-strong rounded-lg inline-block font-bold text-primary">{s.leadTime}</span>,
  },
  { label: 'Minimum Order (MOQ)', render: (s) => <span className="font-bold text-primary">{s.moq}</span> },
  { label: 'Monthly Capacity', striped: true, render: (s) => <span className="text-primary font-medium">{s.capacity}</span> },
  {
    label: 'Verified Claims',
    render: (s, { bestVerified } = {}) => {
      const verified = (s.claims || []).filter((c) => c.state === 'verified')
      return (
        <>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="font-bold text-brand-teal">{verified.length} of {s.claims?.length || 0} claims verified</span>
            {bestVerified != null && verified.length === bestVerified && (
              <span className="px-1.5 py-0.5 rounded bg-brand-mint/30 text-brand-teal text-[10px] font-bold">Top</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {verified.slice(0, 3).map((c) => (
              <span key={c.key} className="px-2 py-0.5 bg-brand-mint/25 text-brand-teal font-semibold rounded text-[10px] border border-brand-teal/20">
                {c.label}
              </span>
            ))}
          </div>
        </>
      )
    },
  },
]

export function ComparisonScreen({ onShowToast = null }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [suppliers, setSuppliers] = useState(null)
  const [hasError, setHasError] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  const [filterQuery, setFilterQuery] = useState('')
  const debouncedFilter = useDebounce(filterQuery, 200)

  useEffect(() => {
    const controller = new AbortController()
    setHasError(false)
    supplierRepository
      .search({}, { signal: controller.signal })
      .then((results) => { if (!controller.signal.aborted) setSuppliers(results) })
      .catch(() => { if (!controller.signal.aborted) setHasError(true) })
    return () => controller.abort()
  }, [retryToken])

  const idsParam = searchParams.get('ids') || ''
  const selectedIds = useMemo(() => new Set(idsParam.split(',').filter(Boolean)), [idsParam])
  const selected = useMemo(() => (suppliers || []).filter((s) => selectedIds.has(s.id)), [suppliers, selectedIds])

  const filteredSuppliers = useMemo(() => {
    if (!suppliers) return []
    const q = debouncedFilter.trim().toLowerCase()
    if (!q) return suppliers
    return suppliers.filter((s) => `${s.tradeName} ${s.category} ${s.location}`.toLowerCase().includes(q))
  }, [suppliers, debouncedFilter])

  const setIds = useCallback((ids) => {
    const updated = new URLSearchParams(searchParams)
    if (ids.length > 0) updated.set('ids', ids.join(','))
    else updated.delete('ids')
    setSearchParams(updated)
  }, [searchParams, setSearchParams])

  const toggleId = useCallback((id) => {
    const next = new Set(selectedIds)
    next.has(id) ? next.delete(id) : next.add(id)
    setIds([...next])
  }, [selectedIds, setIds])

  const selectTopTwo = () => { if (suppliers?.length) setIds(suppliers.slice(0, 2).map((s) => s.id)) }
  const addAnother = useCallback(() => {
    if (!suppliers?.length) return
    const existing = selected.map((s) => s.id)
    const nextCandidate = suppliers.find((s) => !selectedIds.has(s.id))
    if (nextCandidate) setIds([...existing, nextCandidate.id])
  }, [suppliers, selected, selectedIds, setIds])

  const handleClear = useCallback(() => {
    setIds([])
    onShowToast?.('Cleared comparison selection.', 'info')
  }, [setIds, onShowToast])

  const handleCopyLink = useCallback(async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(window.location.href)
      onShowToast?.('Comparison link copied to clipboard!')
    } catch {
      onShowToast?.('Could not copy comparison link.', 'error')
    }
  }, [onShowToast])

  const highlights = useMemo(() => {
    if (selected.length < 2) return {}
    const ratings = selected.map((s) => s.rating || 4.5)
    const verifiedCounts = selected.map((s) => (s.claims || []).filter((c) => c.state === 'verified').length)
    const maxRating = Math.max(...ratings)
    const maxVerified = Math.max(...verifiedCounts)
    return {
      bestRating: ratings.some((r) => r < maxRating) ? maxRating : null,
      bestVerified: verifiedCounts.some((c) => c < maxVerified) ? maxVerified : null,
    }
  }, [selected])

  if (hasError) {
    return (
      <main className="flex-grow w-full max-w-container-max mx-auto px-lg py-12">
        <div className="bg-surface-card border border-error/30 rounded-2xl p-8 text-center max-w-md mx-auto shadow-sm">
          <span className="material-symbols-outlined text-4xl text-error mb-3">warning</span>
          <h2 className="font-title-lg text-lg font-bold text-primary mb-2">Could Not Load Suppliers</h2>
          <p className="text-body-muted text-sm mb-6">Failed to retrieve candidate suppliers for comparison.</p>
          <button type="button" onClick={() => setRetryToken((t) => t + 1)} className="workspace-primary">Try Again</button>
        </div>
      </main>
    )
  }

  return (
    <main className="flex-grow w-full max-w-container-max mx-auto px-lg py-8 md:py-12 flex flex-col gap-6">
      <div>
        <Link to="/search" className="inline-flex items-center gap-1 text-xs font-bold text-brand-teal hover:underline mb-3 uppercase tracking-wider">
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          Back to Supplier Discovery
        </Link>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display-md text-2xl md:text-3xl font-bold text-primary">Supplier Comparison Matrix</h1>
              <span className="px-3 py-1 bg-brand-mint/30 text-brand-teal text-xs font-bold rounded-full border border-brand-teal/20">
                {selected.length} candidate{selected.length === 1 ? '' : 's'} selected
              </span>
            </div>
            <p className="text-body-muted text-sm mt-1">Compare verified manufacturers side by side on trust standing, lead times, MOQ, and audit claims.</p>
          </div>
          <div className="flex items-center gap-2">
            {selected.length > 0 && (
              <>
                <button type="button" onClick={handleCopyLink} className="px-3 py-2 text-xs font-bold text-brand-teal hover:bg-brand-mint/20 bg-surface-card border border-brand-teal/30 rounded-lg flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm">link</span>
                  Copy Link
                </button>
                <button type="button" onClick={handleClear} className="px-3 py-2 text-xs font-bold text-body-muted hover:text-error bg-surface-card border border-hairline rounded-lg">
                  Clear Selection
                </button>
              </>
            )}
            {selected.length < 2 && (
              <button type="button" onClick={selected.length === 1 ? addAnother : selectTopTwo} className="px-4 py-2 text-xs font-bold text-on-primary bg-primary rounded-lg hover:opacity-90 shadow-sm flex items-center gap-1">
                <span className="material-symbols-outlined text-sm">compare_arrows</span>
                {selected.length === 1 ? 'Add Another' : 'Compare Top 2'}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 xl:col-span-3 bg-surface-card border border-hairline rounded-2xl p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-primary">Candidates</h2>
            <span className="text-xs text-body-muted">{selected.length} / {suppliers?.length || 0}</span>
          </div>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-2.5 top-2 text-sm text-body-muted">search</span>
            <input
              type="text"
              placeholder="Filter candidates..."
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-hairline rounded-lg text-primary focus:outline-none focus:border-brand-teal"
            />
          </div>
          <div className="flex flex-col gap-1.5 max-h-[500px] overflow-y-auto pr-1">
            {suppliers === null && <p className="text-xs text-body-muted py-4 text-center motion-safe:animate-pulse">Loading candidates…</p>}
            {suppliers !== null && filteredSuppliers.length === 0 && (
              <p className="text-xs text-body-muted py-4 text-center">No matching candidates.</p>
            )}
            {filteredSuppliers.map((s) => {
              const checked = selectedIds.has(s.id)
              return (
                <label
                  key={s.id}
                  className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 text-xs ${
                    checked ? 'bg-brand-mint/15 border-brand-teal/40' : 'bg-surface border-hairline/70 hover:bg-surface-strong'
                  }`}
                >
                  <input type="checkbox" checked={checked} onChange={() => toggleId(s.id)} className="mt-0.5 accent-brand-teal w-4 h-4 rounded cursor-pointer shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-primary truncate">{s.tradeName}</p>
                    <p className="text-[11px] text-body-muted truncate mb-1.5">{s.category}</p>
                    <TrustBand trust={s.trust} compact />
                  </div>
                </label>
              )
            })}
          </div>
        </aside>

        <section className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4">
          {suppliers === null ? (
            <div className="bg-surface-card border border-hairline rounded-2xl p-12 text-center shadow-sm motion-safe:animate-pulse">
              <p className="text-sm font-bold text-primary">Loading comparison matrix…</p>
            </div>
          ) : selected.length === 0 ? (
            <div className="bg-surface-card border-2 border-dashed border-hairline rounded-2xl p-12 text-center shadow-sm flex flex-col items-center">
              <div className="w-14 h-14 rounded-2xl bg-brand-mint/30 text-brand-teal flex items-center justify-center mb-4">
                <span className="material-symbols-outlined text-3xl">compare_arrows</span>
              </div>
              <h2 className="font-title-lg text-lg font-bold text-primary mb-1">No Suppliers Selected for Comparison</h2>
              <p className="text-body-muted text-sm max-w-md mb-6">Check two or more suppliers on the left to compare lead times, trust ratings, and compliance side by side.</p>
              <button type="button" onClick={selectTopTwo} className="workspace-primary text-xs gap-1.5">
                <span className="material-symbols-outlined text-sm">compare_arrows</span>
                Compare First 2 Suppliers
              </button>
            </div>
          ) : (
            <>
              {selected.length === 1 && (
                <div className="bg-brand-mint/20 border border-brand-teal/30 rounded-xl p-3.5 flex items-center justify-between text-xs text-primary">
                  <span>Viewing <strong>{selected[0].tradeName}</strong>. Check 1 more candidate to compare side by side.</span>
                  <button type="button" onClick={addAnother} className="font-bold text-brand-teal hover:underline shrink-0 ml-3">+ Add Another</button>
                </div>
              )}
              <div className="bg-surface-card border border-hairline rounded-2xl shadow-sm overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[550px]">
                  <thead>
                    <tr className="border-b border-hairline bg-surface">
                      <th className="p-4 text-xs font-bold text-body-muted uppercase tracking-wider w-44 sticky left-0 bg-surface z-10 border-r border-hairline">Candidate</th>
                      {selected.map((s) => (
                        <th key={s.id} className="p-4 min-w-[200px] border-r border-hairline last:border-r-0 align-top">
                          <div className="flex justify-between items-start gap-2">
                            <Link to={`/suppliers/${s.id}`} className="font-title-lg text-sm font-bold text-primary hover:text-brand-teal line-clamp-1">{s.tradeName}</Link>
                            <button type="button" onClick={() => toggleId(s.id)} aria-label={`Remove ${s.tradeName}`} className="text-body-muted hover:text-error p-1 rounded">
                              <span className="material-symbols-outlined text-sm">close</span>
                            </button>
                          </div>
                          <p className="text-[11px] text-body-muted truncate mt-0.5">{s.location}</p>
                          <div className="mt-2"><TrustBand trust={s.trust} compact /></div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline text-xs">
                    {SPEC_ROWS.map((row) => (
                      <tr key={row.label} className={`${row.striped ? 'bg-surface/25' : ''} hover:bg-surface/50 transition-colors`}>
                        <td className="p-4 font-bold text-primary sticky left-0 bg-surface-card z-10 border-r border-hairline">{row.label}</td>
                        {selected.map((s) => (
                          <td key={s.id} className="p-4 border-r border-hairline last:border-r-0">{row.render(s, highlights)}</td>
                        ))}
                      </tr>
                    ))}
                    <tr className="bg-surface/40">
                      <td className="p-4 font-bold text-primary sticky left-0 bg-surface-card z-10 border-r border-hairline">Actions</td>
                      {selected.map((s) => (
                        <td key={s.id} className="p-4 border-r border-hairline last:border-r-0">
                          <div className="flex flex-col gap-1.5">
                            <Link to={`/verification?supplier=${s.id}`} className="px-3 py-1.5 bg-brand-mint/25 text-brand-teal font-bold rounded-lg text-center hover:bg-brand-mint/40 border border-brand-teal/20">Audit Dossier</Link>
                            <Link to={`/suppliers/${s.id}`} className="px-3 py-1.5 bg-primary text-on-primary font-bold rounded-lg text-center hover:opacity-90">Profile →</Link>
                          </div>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
