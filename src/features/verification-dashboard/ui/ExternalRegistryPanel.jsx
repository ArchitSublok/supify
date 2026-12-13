import { memo } from 'react'

export const ExternalRegistryPanel = memo(function ExternalRegistryPanel({ supplier, registry, onRetryRegistry }) {
  const verifiedClaims = (supplier.claims || []).filter((c) => c.state === 'verified').length
  const totalClaims = supplier.claims?.length || 0

  return (
    <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-lg">
      {/* Live Third-Party GLEIF Legal Entity Registry Check */}
      <section className="bg-surface-card border border-hairline rounded-xl p-lg flex flex-col gap-3 shadow-sm sm:col-span-2">
        <div className="flex justify-between items-start gap-3">
          <div>
            <h3 className="font-title-md text-title-md text-primary font-bold">Global Corporate Registry Lookup</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Live third-party check via GLEIF LEI API for <strong className="text-primary">{supplier.legalName}</strong>
            </p>
          </div>
          <span className="material-symbols-outlined text-brand-teal text-2xl">account_balance</span>
        </div>

        <div className="bg-surface rounded-lg p-md border border-hairline text-xs">
          {registry.status === 'pending_external' && (
            <div role="status" className="flex items-center gap-2 text-primary font-medium">
              <span className="material-symbols-outlined text-base animate-spin text-brand-teal">progress_activity</span>
              <span>Pending external check — querying GLEIF LEI Registry…</span>
            </div>
          )}

          {registry.status === 'matched' && (
            <div className="space-y-2">
              <p className="font-bold text-brand-teal flex items-center gap-1">
                <span className="material-symbols-outlined text-sm" data-fill="true">check_circle</span>
                {registry.records.length} LEI registry record(s) matched
              </p>
              <ul className="divide-y divide-hairline">
                {registry.records.map((rec) => (
                  <li key={rec.lei} className="py-1.5 flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-primary">{rec.name}</span>
                    <span className="font-mono text-[11px] text-body-muted">{rec.lei} · {rec.jurisdiction} · {rec.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {registry.status === 'no_match' && (
            <p className="text-on-surface-variant">
              No public GLEIF LEI record matched this legal name. Manual registry document review is required before issuing a high-trust attestation.
            </p>
          )}

          {registry.status === 'provider_unavailable' && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-error font-medium">
                External registry provider unavailable ({registry.error}). This is not a supplier failure.
              </span>
              <button type="button" onClick={onRetryRegistry} className="workspace-text-button">
                Retry GLEIF check
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Claim Coverage Card */}
      <section className="bg-surface-card border border-hairline rounded-xl p-lg flex flex-col justify-between shadow-sm">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h3 className="font-title-md text-title-md text-primary font-bold">Claim Coverage</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant">Independent evidence status</p>
          </div>
          <span className="material-symbols-outlined text-brand-ochre text-2xl">fact_check</span>
        </div>
        <div className="bg-surface rounded-lg p-md border border-hairline text-xs space-y-2">
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Verified claims</span>
            <strong className="text-primary">{verifiedClaims} / {totalClaims}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Trust gates active</span>
            <strong className="text-primary">{supplier.trust?.gatesApplied?.length || 0}</strong>
          </div>
        </div>
      </section>

      {/* Sanctions & Watchlists Summary */}
      <section className="bg-surface-card rounded-xl p-lg flex flex-col justify-between text-primary border border-hairline shadow-sm">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h3 className="font-title-md text-title-md font-bold">Sanctions &amp; Watchlists</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant">OFAC, UN &amp; EU consolidated lists</p>
          </div>
          <span className="material-symbols-outlined text-2xl text-body-muted">policy</span>
        </div>
        <div className="flex items-center gap-3 bg-surface p-3 rounded-lg border border-hairline text-xs text-on-surface-variant">
          <span className="material-symbols-outlined text-xl text-body-muted">info</span>
          <span><strong className="text-primary">Not Checked</strong> — Automated sanctions screening is not yet connected for {supplier.tradeName}.</span>
        </div>
      </section>
    </div>
  )
})
