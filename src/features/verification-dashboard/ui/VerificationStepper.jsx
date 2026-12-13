import { memo } from 'react'

export const VerificationStepper = memo(function VerificationStepper({ activeStep, onSelectStep, registryStatus, supplier = null, approvedState = false }) {
  const claims = supplier?.claims || []
  const verifiedClaims = claims.filter((c) => c.state === 'verified').length
  const totalClaims = claims.length
  const isApproved = Boolean(
    approvedState || supplier?.trust?.band === 'verified' || supplier?.trust?.band === 'audited',
  )

  const steps = [
    {
      label: '1. Legal Entity Check',
      sub:
        registryStatus === 'pending_external'
          ? 'Querying GLEIF…'
          : registryStatus === 'matched'
            ? 'LEI Record Found'
            : registryStatus === 'no_match'
              ? 'No LEI Match'
              : registryStatus === 'provider_unavailable'
                ? 'Registry Unavailable'
                : 'Not checked',
      done: registryStatus === 'matched',
      inProgress: registryStatus === 'pending_external',
    },
    { label: '2. Sanctions & Watchlist', sub: 'Not checked', done: false, inProgress: false },
    {
      label: '3. Document Evidence',
      sub: `${verifiedClaims}/${totalClaims} Claims Verified`,
      done: totalClaims > 0 && verifiedClaims === totalClaims,
      inProgress: totalClaims > 0 && verifiedClaims < totalClaims,
    },
    {
      label: '4. Verifier Sign-off',
      sub: isApproved ? 'Attested' : 'Pending Sign-off',
      done: isApproved,
      inProgress: !isApproved,
    },
  ]

  return (
    <div className="bg-surface-card border border-hairline rounded-xl p-lg flex flex-col md:flex-row justify-between items-center relative shadow-sm">
      <div className="hidden md:block absolute top-1/2 left-lg right-lg h-0.5 bg-hairline -z-0 -translate-y-1/2" />
      {steps.map((step, idx) => (
        <button
          key={step.label}
          type="button"
          onClick={() => onSelectStep(idx)}
          className={`flex flex-col items-center z-10 bg-surface-card px-md mb-md md:mb-0 cursor-pointer rounded-lg p-2 transition-all ${
            activeStep === idx ? 'ring-2 ring-primary' : !step.done && !step.inProgress ? 'opacity-70' : ''
          }`}
        >
          <div className={`w-9 h-9 rounded-full flex items-center justify-center mb-xs shadow-sm ${
            step.done ? 'bg-brand-teal text-on-primary'
              : step.inProgress ? 'bg-brand-ochre text-primary border-2 border-primary'
              : 'bg-surface border border-hairline text-on-surface-variant font-bold text-sm'
          }`}>
            {step.done ? (
              <span className="material-symbols-outlined text-base" data-fill="true">check</span>
            ) : step.inProgress ? (
              <span className="material-symbols-outlined text-base">hourglass_empty</span>
            ) : (
              idx + 1
            )}
          </div>
          <span className={`font-button text-button font-bold ${step.done || step.inProgress ? 'text-primary' : 'text-on-surface-variant'}`}>
            {step.label}
          </span>
          <span className={`text-[11px] font-semibold ${step.done ? 'text-brand-teal' : step.inProgress ? 'text-brand-ochre font-bold' : 'text-body-muted'}`}>
            {step.sub}
          </span>
        </button>
      ))}
    </div>
  )
})
