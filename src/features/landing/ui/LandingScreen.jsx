import { useContext } from 'react'
import { UserRoleContext } from '../../../entities/user/model/UserRoleContext'

const HERO_ALT =
  'Illustration of the Supify trust model. A supplier at trust band Verified, with the identity ' +
  'gate passed. Five evidence rungs, from self-declared to site-verified. Seven scored pillars. ' +
  'A sample claim: GST registration, confirmed by registry check four days ago. A factory audit ' +
  'expiring in twelve days, showing that trust decays over time.'

const PROOF_POINTS = ['Time-bounded attestations', 'Third-party API checks', 'Inspectable evidence']

const FEATURE_CARDS = [
  {
    title: 'Smart Discovery',
    icon: 'search',
    route: '/search',
    cardClass: 'bg-brand-pink text-on-primary',
    body: 'Instantly match with verified suppliers using multi-attribute search, filters, and side-by-side comparison.',
    preview: { title: 'Aravind Fasteners', sub: '82/100 Trust Score · Fasteners', badge: 'Verified' },
  },
  {
    title: 'Verification Engine',
    icon: 'verified',
    route: '/verification',
    requiresRole: true,
    cardClass: 'bg-brand-teal text-on-primary',
    body: 'Every supplier claim undergoes structured evidence checks, live GLEIF registry lookups, and time-bounded attestations.',
    preview: { title: 'GLEIF LEI Live Lookup', sub: 'Evidence Queue · Append-only Ledger', badge: 'Audited' },
  },
  {
    title: 'Supplier Workspace',
    icon: 'gavel',
    route: '/supplier',
    cardClass: 'bg-brand-lavender text-primary lg:col-span-1 md:col-span-2',
    body: 'Resumable multi-step onboarding with local autosave, persistent preparation checklist, and live portfolio preview.',
    preview: { title: 'ISO 9001:2015 Evidence', sub: 'Autosaved locally · Zero lost drafts', badge: 'Ready' },
  },
]

export function LandingScreen({ onNavigate, onOpenAuth, onShowToast }) {
  const userSession = useContext(UserRoleContext)

  const handleVerificationClick = () => {
    if (!userSession?.role) {
      onShowToast?.('Please log in first to access the Verification Engine.', 'error')
      onOpenAuth?.('login')
      return
    }
    onNavigate('/verification')
  }

  return (
    <main className="flex-grow w-full">
      {/* Hero Section */}
      <section className="max-w-container-max mx-auto px-lg py-12 md:py-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-center">
          <div className="lg:col-span-7 flex flex-col gap-lg">
            <h1 className="font-display-xl-mobile text-display-xl-mobile md:font-display-xl md:text-display-xl text-primary max-w-[800px] leading-tight">
              Source with <span className="text-brand-coral">confidence</span>.
            </h1>

            <p className="font-title-lg text-title-lg text-on-surface-variant max-w-2xl">
              The B2B platform that turns chaotic supplier discovery into a verified, transparent process.
              Build your supply chain with clarity and zero blind trust.
            </p>

            <div className="flex flex-wrap gap-md mt-2">
              <button
                type="button"
                onClick={() => onNavigate('/search')}
                className="font-button text-button bg-primary text-on-primary px-xl py-md rounded-xl hover:opacity-90 transition-all inline-flex items-center justify-center h-12 gap-2 shadow-md font-bold"
              >
                <span>Start Sourcing Free</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </button>
              <button
                type="button"
                onClick={handleVerificationClick}
                className="font-button text-button bg-surface-card text-primary border border-hairline px-xl py-md rounded-xl hover:bg-surface-variant transition-colors inline-flex items-center justify-center h-12 font-semibold"
              >
                Verification Engine
              </button>
            </div>

            <div className="flex items-center gap-6 pt-4 text-xs text-body-muted font-medium flex-wrap">
              {PROOF_POINTS.map((point) => (
                <div key={point} className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-brand-teal text-base" data-fill="true">check_circle</span>
                  <span>{point}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Hero Trust Model Artifact */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end relative">
            <div className="absolute inset-0 bg-brand-peach opacity-20 rounded-full blur-3xl -z-10 translate-x-10 translate-y-10" />
            <div role="img" aria-label={HERO_ALT} className="w-full max-w-md grid grid-cols-3 gap-2.5 animate-float">
              <div className="col-span-2 bg-brand-teal border-2 border-primary rounded-xl p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex flex-col justify-between min-h-[118px]">
                <span className="text-[9px] uppercase font-bold text-on-primary/70 tracking-wider">Trust band</span>
                <div>
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="material-symbols-outlined text-on-primary text-xl" data-fill="true">verified</span>
                    <span className="font-display-sm text-on-primary font-bold text-2xl">Verified</span>
                  </div>
                  <div className="text-[10px] text-on-primary/80">Identity gate passed</div>
                </div>
              </div>

              <div className="bg-brand-coral border-2 border-primary rounded-xl p-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex flex-col justify-between">
                <span className="text-[9px] uppercase font-bold text-primary/70">Methods</span>
                <div>
                  <div className="font-display-sm text-primary font-bold text-3xl leading-none">5</div>
                  <div className="text-[9px] text-primary/80 mt-0.5">evidence rungs</div>
                </div>
              </div>

              <div className="bg-brand-lavender border-2 border-primary rounded-xl p-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex flex-col justify-between">
                <span className="text-[9px] uppercase font-bold text-primary/70">Pillars</span>
                <div>
                  <div className="font-display-sm text-primary font-bold text-3xl leading-none">7</div>
                  <div className="text-[9px] text-primary/70 mt-0.5">scored areas</div>
                </div>
              </div>

              <div className="col-span-2 bg-surface-bright border-2 border-primary rounded-xl p-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex items-center gap-2">
                <span className="material-symbols-outlined text-brand-teal text-base shrink-0" data-fill="true">check_circle</span>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-primary truncate">GST Registration</div>
                  <div className="text-[9px] text-body-muted">Registry check · 4 days ago</div>
                </div>
              </div>

              <div className="col-span-3 bg-brand-peach border-2 border-primary rounded-xl p-3.5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-bold text-primary flex items-center gap-1">
                    <span className="material-symbols-outlined text-sm" data-fill="true">schedule</span>
                    Trust decays over time
                  </span>
                  <span className="text-[9px] text-primary/70">Audit · 12 days left</span>
                </div>
                <div className="w-full bg-primary/15 rounded-full h-1.5 overflow-hidden" aria-hidden="true">
                  <div className="bg-brand-coral h-1.5 rounded-full w-[22%]" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Cards Grid */}
      <section className="max-w-container-max mx-auto px-lg py-12 md:py-section">
        <div className="text-center mb-xl">
          <h2 className="font-display-lg text-display-lg text-primary mb-md">Built for modern teams.</h2>
          <p className="font-title-md text-title-md text-on-surface-variant max-w-2xl mx-auto">
            Everything you need to discover, verify, and manage suppliers in one workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
          {FEATURE_CARDS.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => (card.requiresRole ? handleVerificationClick() : onNavigate(card.route))}
              className={`${card.cardClass} text-left rounded-xl p-xl flex flex-col gap-lg shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-all duration-200 border-2 border-primary h-full`}
            >
              <div className="flex items-center justify-between w-full">
                <h3 className="font-title-lg text-title-lg font-bold">{card.title}</h3>
                <span className="material-symbols-outlined text-4xl" data-fill="true">{card.icon}</span>
              </div>
              <p className="font-body-md text-body-md opacity-95 flex-grow">{card.body}</p>
              <div className="bg-on-primary text-primary p-md rounded-lg w-full shadow-sm border border-primary/20 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{card.preview.title}</div>
                  <div className="text-[10px] text-body-muted truncate">{card.preview.sub}</div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-brand-mint/30 text-brand-teal shrink-0">
                  {card.preview.badge}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* CTA Band */}
      <section className="max-w-container-max mx-auto px-lg py-12">
        <div className="bg-surface-card border-2 border-primary rounded-2xl p-8 md:p-14 shadow-lg flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="max-w-xl">
            <span className="font-label-uppercase text-label-uppercase text-brand-teal font-bold block mb-2">
              Ready to upgrade your supply chain?
            </span>
            <h2 className="font-display-md text-display-md text-primary mb-3">
              Discover verified partners without blind trust.
            </h2>
            <div className="flex flex-wrap gap-4 mt-5">
              <button type="button" onClick={() => onNavigate('/search')} className="workspace-primary">Explore Suppliers Now</button>
              <button type="button" onClick={handleVerificationClick} className="workspace-secondary">View Verification Engine</button>
            </div>
          </div>
          <div className="flex flex-col items-center justify-center p-6 bg-brand-peach/30 rounded-xl border border-primary/20 text-center min-w-[220px]">
            <span className="material-symbols-outlined text-4xl text-brand-coral mb-2" data-fill="true">shield</span>
            <div className="font-display-sm text-display-sm font-bold text-primary">100%</div>
            <div className="text-xs text-primary font-semibold">Evidence-Backed Ledger</div>
          </div>
        </div>
      </section>
    </main>
  )
}
