import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SupplierCard } from '../../../entities/supplier/ui/SupplierCard'
import { supplierRepository } from '../../../shared/api/supplierRepository'
import { useDebounce } from '../../../shared/hooks/useDebounce'
import { useInfiniteScroll } from '../../../shared/hooks/useInfiniteScroll'
import { Pagination } from '../../../shared/ui/Pagination'
import { CardGridSkeleton } from '../../../shared/ui/Skeleton'

const PAGE_SIZE = 6
const BANDS = [
  { id: '', label: 'All' },
  { id: 'audited', label: 'Audited' },
  { id: 'verified', label: 'Verified' },
  { id: 'basic', label: 'Basic' },
  { id: 'unverified', label: 'Unverified' },
]
const REGIONS = ['All Regions', 'North America', 'Europe', 'Asia Pacific', 'India']
const INDUSTRIES = ['All Industries', 'Textiles', 'Packaging', 'Electronics', 'Machining', 'Industrial fasteners', 'Sheet-metal fabrication']

export function SearchScreen({ onOpenSupplier = null }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlQuery = searchParams.get('q') || ''
  const band = searchParams.get('band') || ''
  const region = searchParams.get('region') || 'All Regions'
  const industry = searchParams.get('industry') || 'All Industries'
  const certs = searchParams.get('certs') || ''
  const leadMax = searchParams.get('lead_max') || ''
  const sortBy = searchParams.get('sort') || 'relevance'
  const viewMode = searchParams.get('view') === 'stream' ? 'stream' : 'pages'
  const page = Math.max(1, Number(searchParams.get('page')) || 1)
  const isSelectToVerifyPrompt = searchParams.get('prompt') === 'select_to_verify'

  const [searchInput, setSearchInput] = useState(urlQuery)
  const debouncedInput = useDebounce(searchInput, 250)
  const [suppliers, setSuppliers] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [streamLimit, setStreamLimit] = useState(PAGE_SIZE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => { setSearchInput(urlQuery) }, [urlQuery])

  const updateParams = useCallback((next, { resetPage = true } = {}) => {
    setSearchParams((prev) => {
      const updated = new URLSearchParams(prev)
      updated.delete('prompt')
      if (resetPage && !('page' in next)) updated.delete('page')
      Object.entries(next).forEach(([key, value]) => {
        if (value && value !== 'All Regions' && value !== 'All Industries' && value !== 'relevance' && value !== 'pages' && value !== 1) {
          updated.set(key, String(value))
        } else {
          updated.delete(key)
        }
      })
      return updated
    })
  }, [setSearchParams])

  useEffect(() => {
    if (debouncedInput !== urlQuery) updateParams({ q: debouncedInput })
  }, [debouncedInput, urlQuery, updateParams])

  useEffect(() => { setStreamLimit(PAGE_SIZE) }, [urlQuery, band, region, industry, certs, leadMax, sortBy, viewMode])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    const filters = { query: urlQuery, band, region, industry, certs, leadMax, sortBy }
    const req = viewMode === 'stream'
      ? supplierRepository.search(filters, { signal: controller.signal }).then((all) => ({
          items: all,
          total: all.length,
          totalPages: Math.max(1, Math.ceil(all.length / PAGE_SIZE)),
        }))
      : supplierRepository.searchPage({ ...filters, page, pageSize: PAGE_SIZE }, { signal: controller.signal })

    req
      .then((res) => {
        if (controller.signal.aborted) return
        setSuppliers(res.items)
        setTotal(res.total)
        setTotalPages(res.totalPages)
        setLoading(false)
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.kind === 'aborted') return
        setSuppliers([])
        setTotal(0)
        setError(err?.message || 'Unable to scan supplier repository. Please try again.')
        setLoading(false)
      })

    return () => controller.abort()
  }, [urlQuery, band, region, industry, certs, leadMax, sortBy, page, viewMode, retryCount])

  const visibleSuppliers = viewMode === 'stream' ? suppliers.slice(0, streamLimit) : suppliers
  const hasMoreStream = viewMode === 'stream' && visibleSuppliers.length < total
  const loadMore = useCallback(() => setStreamLimit((n) => n + PAGE_SIZE), [])
  const sentinelRef = useInfiniteScroll({ hasMore: hasMoreStream, loading, onLoadMore: loadMore })

  const clearAllFilters = () => { setSearchInput(''); setSearchParams({}) }
  const hasActiveFilters = Boolean(urlQuery || band || region !== 'All Regions' || industry !== 'All Industries' || certs || leadMax)

  return (
    <main className="flex-grow w-full max-w-container-max mx-auto px-lg py-8 md:py-12 flex flex-col gap-8">
      {isSelectToVerifyPrompt && (
        <div className="bg-brand-mint/25 border-2 border-brand-teal/30 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-xl text-brand-teal" data-fill="true">verified</span>
            <p className="text-xs text-primary">
              <strong>Select a Supplier to Run Verification:</strong> click <strong>"Verify"</strong> on any card below.
            </p>
          </div>
          <button type="button" onClick={() => updateParams({})} aria-label="Dismiss banner" className="text-primary p-1 rounded-lg">
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
      )}

      <section className="flex flex-col gap-lg">
        <div className="flex flex-col md:flex-row gap-md items-start md:items-center justify-between">
          <div>
            <h1 className="font-display-md text-display-md text-primary mb-xs font-bold">Supplier Solutions</h1>
            <p className="text-body-muted font-body-md text-body-md">Discover verified partners with transparent trust ratings.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-body-muted">Standing:</span>
            <div className="flex flex-wrap gap-1 bg-surface-card p-1 rounded-xl border border-hairline" role="group" aria-label="Trust band filter">
              {BANDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={band === b.id}
                  onClick={() => updateParams({ band: b.id })}
                  className={`text-xs px-3 py-1.5 rounded-lg font-button transition-colors ${
                    band === b.id ? 'bg-primary text-on-primary font-bold shadow-sm' : 'text-primary hover:bg-surface-variant'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-surface-card rounded-xl border border-hairline p-lg flex flex-col lg:flex-row gap-md items-end shadow-sm">
          <div className="w-full lg:flex-1">
            <label htmlFor="supplier-search" className="block text-body-sm font-semibold text-primary mb-xs">Search</label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-body-muted" aria-hidden="true">search</span>
              <input
                id="supplier-search"
                className="w-full pl-10 pr-8 py-3 bg-background border border-hairline rounded-lg focus:outline-none focus:border-primary text-primary placeholder:text-body-muted"
                placeholder="Search by name, material, capability, or keyword..."
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              {searchInput && (
                <button type="button" aria-label="Clear search" onClick={() => { setSearchInput(''); updateParams({ q: '' }) }} className="absolute right-3 top-1/2 -translate-y-1/2 text-body-muted hover:text-primary">
                  <span className="material-symbols-outlined text-sm">close</span>
                </button>
              )}
            </div>
          </div>

          <div className="w-full lg:w-48">
            <label htmlFor="region-filter" className="block text-body-sm font-semibold text-primary mb-xs">Region</label>
            <select id="region-filter" className="w-full px-4 py-3 bg-background border border-hairline rounded-lg text-primary cursor-pointer" value={region} onChange={(e) => updateParams({ region: e.target.value })}>
              {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>

          <div className="w-full lg:w-52">
            <label htmlFor="industry-filter" className="block text-body-sm font-semibold text-primary mb-xs">Industry</label>
            <select id="industry-filter" className="w-full px-4 py-3 bg-background border border-hairline rounded-lg text-primary cursor-pointer" value={industry} onChange={(e) => updateParams({ industry: e.target.value })}>
              {INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </div>
        </div>

        <div className="flex gap-xs flex-wrap items-center text-xs">
          <span className="text-body-muted font-medium mr-1">Filters:</span>
          {[
            { active: certs === 'iso', label: 'ISO 9001', onClick: () => updateParams({ certs: certs === 'iso' ? '' : 'iso' }) },
            { active: leadMax === '14', label: 'Lead Time ≤ 14 days', onClick: () => updateParams({ lead_max: leadMax === '14' ? '' : '14' }) },
          ].map((pill) => (
            <button
              key={pill.label}
              type="button"
              aria-pressed={pill.active}
              onClick={pill.onClick}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-medium transition-colors ${
                pill.active ? 'bg-primary text-on-primary font-bold' : 'bg-surface-strong text-primary hover:bg-surface-variant'
              }`}
            >
              <span>{pill.label}</span>
              {pill.active && <span className="material-symbols-outlined text-xs">check</span>}
            </button>
          ))}
          {hasActiveFilters && <button type="button" onClick={clearAllFilters} className="text-brand-coral hover:underline font-semibold ml-2">Reset All</button>}
        </div>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap justify-between items-center gap-3">
          <p className="text-body-md text-body-muted font-medium">
            Showing <strong className="text-primary">{visibleSuppliers.length}</strong> of <strong className="text-primary">{total}</strong> suppliers
          </p>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1 bg-surface-card border border-hairline rounded-lg p-0.5 text-xs" role="group" aria-label="List mode">
              {[['pages', 'Pages'], ['stream', 'Infinite Scroll']].map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={viewMode === mode}
                  onClick={() => updateParams(mode === 'stream' ? { view: 'stream', page: 1 } : { view: 'pages' }, { resetPage: false })}
                  className={`px-2.5 py-1 rounded font-semibold ${viewMode === mode ? 'bg-primary text-on-primary' : 'text-primary'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-xs">
              <label htmlFor="sort-select" className="text-body-sm text-body-muted">Sort by:</label>
              <select id="sort-select" className="bg-transparent border-none text-primary font-semibold cursor-pointer text-sm" value={sortBy} onChange={(e) => updateParams({ sort: e.target.value })}>
                <option value="relevance">Relevance</option>
                <option value="rating">Rating (High to Low)</option>
                <option value="leadTime">Lead Time (Shortest)</option>
                <option value="moq">MOQ (Lowest)</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <CardGridSkeleton count={PAGE_SIZE} />
        ) : error ? (
          <div role="alert" className="p-12 text-center bg-surface-card border-2 border-dashed border-error/40 rounded-2xl flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-5xl text-error">error_outline</span>
            <h3 className="font-title-lg text-title-lg text-primary font-bold">Unable to load suppliers</h3>
            <p className="text-body-muted max-w-md">{error}</p>
            <button type="button" onClick={() => { supplierRepository.clearCache(); setRetryCount((c) => c + 1) }} className="workspace-primary mt-2">Retry Search</button>
          </div>
        ) : visibleSuppliers.length > 0 ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 auto-rows-fr">
              {visibleSuppliers.map((supplier) => (
                <div key={supplier.id} className="cv-auto h-full">
                  <SupplierCard supplier={supplier} onOpen={onOpenSupplier} />
                </div>
              ))}
            </div>
            {viewMode === 'pages' ? (
              <Pagination page={page} totalPages={totalPages} totalItems={total} pageSize={PAGE_SIZE} onPageChange={(nextPage) => updateParams({ page: nextPage }, { resetPage: false })} />
            ) : (
              <div ref={sentinelRef} className="mt-8 text-center">
                {hasMoreStream ? (
                  <button type="button" onClick={loadMore} className="workspace-secondary">Load more suppliers ({total - visibleSuppliers.length} remaining)</button>
                ) : (
                  <p className="text-xs text-body-muted">All {total} matching suppliers loaded.</p>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="p-12 text-center bg-surface-card border-2 border-dashed border-hairline rounded-2xl flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-5xl text-brand-coral">search_off</span>
            <h3 className="font-title-lg text-title-lg text-primary font-bold">No suppliers match your current filters</h3>
            <p className="text-body-muted max-w-md">Try adjusting your query or resetting your filters to see available partners.</p>
            <button type="button" onClick={clearAllFilters} className="workspace-primary mt-2">Clear All Filters</button>
          </div>
        )}
      </section>
    </main>
  )
}
