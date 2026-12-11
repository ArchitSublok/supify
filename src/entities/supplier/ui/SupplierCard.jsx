import { memo } from 'react'
import { Link } from 'react-router-dom'
import { TrustBand } from '../../trust/ui/TrustBand'

const BG_HEADER = {
  'brand-teal': 'bg-brand-teal',
  'brand-pink': 'bg-brand-pink',
  'brand-ochre': 'bg-brand-ochre',
  'brand-lavender': 'bg-brand-lavender',
  'brand-peach': 'bg-brand-peach',
  'brand-coral': 'bg-brand-coral',
}

const ACCENT_TEXT = {
  'brand-teal': 'text-brand-teal group-hover:text-brand-teal',
  'brand-pink': 'text-brand-pink group-hover:text-brand-pink',
  'brand-ochre': 'text-brand-ochre group-hover:text-brand-ochre',
  'brand-lavender': 'text-purple-700 group-hover:text-purple-700',
  'brand-peach': 'text-orange-700 group-hover:text-orange-700',
  'brand-coral': 'text-brand-coral group-hover:text-brand-coral',
}

export const SupplierCard = memo(function SupplierCard({ supplier, onOpen = null }) {
  const bgHeaderClass = BG_HEADER[supplier.themeColor] || 'bg-brand-teal'
  const textColorClass = ACCENT_TEXT[supplier.themeColor] || 'text-brand-teal group-hover:text-brand-teal'
  const serverScore = typeof supplier.trust?.overallScore === 'number' && supplier.trust.overallScore > 0
    ? supplier.trust.overallScore
    : null
  const verifiedClaimsCount = (supplier.claims || []).filter((c) => c.state === 'verified').length

  return (
    <article className="bg-surface-card border border-hairline rounded-2xl overflow-hidden hover:border-outline transition-all duration-200 group flex flex-col h-full shadow-sm hover:shadow-md">
      {/* Saturated Banner Header */}
      <div className={`min-h-24 ${bgHeaderClass} p-4 relative overflow-hidden flex-shrink-0 flex items-center justify-between gap-2`}>
        <div className="relative z-10 max-w-[70%]">
          <div className="bg-on-primary/95 rounded-xl p-1 shadow-sm">
            <TrustBand trust={supplier.trust} />
          </div>
        </div>

        {/* Server-provided Trust Score (never computed on client) */}
        <div className="relative z-10 bg-on-primary/95 backdrop-blur-sm rounded-xl px-3 py-1.5 flex flex-col items-center justify-center shadow-md border border-black/5 min-w-[64px]">
          <div className="flex items-center gap-0.5">
            <span className={`font-display-sm text-base font-extrabold leading-none ${textColorClass}`}>
              {serverScore ?? '—'}
            </span>
            {serverScore !== null && <span className="text-[10px] text-body-muted font-bold">/100</span>}
          </div>
          <span className="text-[9px] font-bold uppercase tracking-wider text-body-muted leading-tight mt-0.5">
            {serverScore !== null ? 'Trust Score' : 'Unscored'}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-5 flex flex-col flex-1 bg-surface-card">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-body-muted uppercase tracking-wider mb-1">
          <span className="truncate">{supplier.category}</span>
          <span className="truncate opacity-80">{supplier.location?.split(',')?.[0] || supplier.location}</span>
        </div>

        <Link
          to={`/suppliers/${supplier.id}`}
          onClick={onOpen ? (e) => { e.preventDefault(); onOpen(supplier.id) } : undefined}
          className="block"
        >
          <h3 className={`font-title-lg text-lg font-bold text-primary mb-1 line-clamp-1 transition-colors cursor-pointer ${textColorClass}`}>
            {supplier.tradeName}
          </h3>
        </Link>

        <p className="text-xs text-body-muted line-clamp-2 min-h-[34px] mb-4 leading-relaxed">
          {supplier.description || 'Industrial supplier with structured claims ledger and inspectable documentation.'}
        </p>

        <div className="grid grid-cols-2 gap-3 p-3 bg-surface rounded-xl border border-hairline/60 mb-4">
          <div>
            <p className="text-[10px] uppercase font-bold text-body-muted mb-0.5">Lead Time</p>
            <p className="text-xs font-bold text-primary truncate">{supplier.leadTime}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-body-muted mb-0.5">Minimum Order</p>
            <p className="text-xs font-bold text-primary truncate">{supplier.moq}</p>
          </div>
        </div>

        <div className="mt-auto pt-3 border-t border-hairline flex flex-col gap-2.5 text-xs">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-1">
              <span className="material-symbols-outlined text-brand-ochre text-sm" data-fill="true">star</span>
              <span className="font-bold text-primary">{supplier.rating || 4.5}</span>
              <span className="text-[11px] text-body-muted">({verifiedClaimsCount} verified)</span>
            </div>
            <span className="text-[10px] uppercase font-bold text-body-muted tracking-wider">{supplier.region || 'Global'}</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <Link
              to={`/compare?ids=${supplier.id}`}
              className="font-button text-[11px] font-bold text-primary bg-surface border border-hairline hover:bg-surface-strong py-1.5 px-1 rounded-lg transition-colors flex items-center justify-center gap-1 text-center shadow-2xs"
              title="Compare this supplier"
            >
              <span className="material-symbols-outlined text-sm">compare_arrows</span>
              <span>Compare</span>
            </Link>
            <Link
              to={`/verification?supplier=${supplier.id}`}
              className="font-button text-[11px] font-bold text-brand-teal bg-brand-mint/20 hover:bg-brand-mint/40 border border-brand-teal/20 py-1.5 px-1 rounded-lg transition-colors flex items-center justify-center gap-1 text-center"
              title="View verification dossier"
            >
              <span className="material-symbols-outlined text-sm" data-fill="true">verified</span>
              <span>Verify</span>
            </Link>
            <Link
              to={`/suppliers/${supplier.id}`}
              onClick={onOpen ? (e) => { e.preventDefault(); onOpen(supplier.id) } : undefined}
              className={`font-button text-[11px] font-bold py-1.5 px-1 rounded-lg transition-colors flex items-center justify-center gap-0.5 text-center bg-surface hover:bg-surface-strong border border-hairline ${textColorClass}`}
              title="View full profile"
            >
              <span>Profile</span>
              <span className="material-symbols-outlined text-xs">arrow_forward</span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  )
})
