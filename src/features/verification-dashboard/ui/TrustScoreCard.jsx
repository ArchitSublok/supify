import { memo } from 'react'
import { TrustBand } from '../../../entities/trust/ui/TrustBand'

export const TrustScoreCard = memo(function TrustScoreCard({ supplier }) {
  const score = typeof supplier.trust?.overallScore === 'number' && supplier.trust.overallScore > 0
    ? supplier.trust.overallScore
    : null

  return (
    <section className="bg-brand-teal rounded-xl p-xl text-on-primary md:col-span-1 flex flex-col justify-between relative overflow-hidden shadow-md border-2 border-primary min-h-[280px]">
      <div className="z-10 relative space-y-4">
        <div>
          <h3 className="font-title-lg text-title-lg font-bold mb-xs">Overall Trust Score</h3>
          <p className="font-body-sm text-body-sm text-brand-mint">
            Server-attested verification ledger for {supplier.tradeName}.
          </p>
        </div>

        <div className="flex items-end gap-xs">
          <span className="font-display-xl text-display-xl leading-none font-bold">
            {score ?? '—'}
          </span>
          <span className="font-title-md text-title-md text-brand-mint pb-2 font-bold">
            {score !== null ? '/100' : 'Unscored'}
          </span>
        </div>

        <div className="bg-on-primary/95 text-primary rounded-xl p-1 inline-block">
          <TrustBand trust={supplier.trust} />
        </div>
      </div>

      {/* Lightweight local SVG watermark (zero external image request) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="absolute -bottom-6 -right-6 w-40 h-40 text-white/10 pointer-events-none"
        fill="currentColor"
      >
        <path d="M60 8L18 26v32c0 28 18 48 42 56 24-8 42-28 42-56V26L60 8zm-6 70L34 58l7-7 13 13 26-26 7 7-33 33z" />
      </svg>
    </section>
  )
})
