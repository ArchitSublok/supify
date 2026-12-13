import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Dropdown } from './Dropdown'

export function Header({
  currentPath: propPath,
  onNavigate,
  onPrefetch,
  onOpenAuth,
  onSignOut,
  user,
  profile,
  isSupabaseAuth,
  role,
  roleOptions,
  onChangeRole,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const location = useLocation()
  const currentPath = propPath || location.pathname

  const navItems = [
    { label: 'Platform', path: '/', end: true },
    { label: 'Solutions', path: '/search', matchPaths: ['/search', '/solutions', '/suppliers', '/compare'] },
    { label: 'Verification', path: '/verification', matchPaths: ['/verification', '/verify'] },
    { label: 'Supplier Workspace', path: '/supplier', matchPaths: ['/supplier'] },
  ]

  const isItemActive = (item, isActive) =>
    isActive || item.matchPaths?.some((p) => currentPath.startsWith(p))

  const handleNav = (path) => {
    setMobileMenuOpen(false)
    onNavigate(path)
  }

  return (
    <header className="bg-background sticky top-0 w-full z-50 border-b border-hairline transition-all duration-200 ease-in-out backdrop-blur-md bg-background/95">
      <div className="flex justify-between items-center px-lg py-md max-w-container-max mx-auto">
        {/* Brand & Nav */}
        <div className="flex items-center gap-xl">
          <button
            onClick={() => handleNav('/')}
            className="font-display-sm text-display-sm font-bold text-primary hover:opacity-80 transition-opacity flex items-center gap-1.5"
          >
            <span className="w-3 h-3 rounded-full bg-brand-coral inline-block"></span>
            Supify
          </button>

          <nav className="hidden lg:flex items-center gap-lg">
            {navItems.map((item) => (
              <NavLink
                key={item.label}
                to={item.path}
                end={item.end}
                onMouseEnter={() => onPrefetch?.(item.path)}
                onFocus={() => onPrefetch?.(item.path)}
                className={({ isActive }) => {
                  const active = isItemActive(item, isActive)
                  return `font-button text-button transition-all duration-150 py-1 ${
                    active
                      ? 'text-primary font-bold border-b-2 border-primary pb-0.5'
                      : 'text-on-surface-variant hover:text-primary hover:opacity-90'
                  }`
                }}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Right CTA Cluster */}
        <div className="hidden md:flex items-center gap-sm">
          {!isSupabaseAuth && role && roleOptions && onChangeRole && (
            <Dropdown label="Role" value={role} options={roleOptions} onSelect={onChangeRole} />
          )}
          {user ? (
            <>
              <span className="text-xs font-medium text-primary bg-surface-card border border-hairline px-3 py-2 rounded-lg">
                <strong className="uppercase text-brand-teal mr-1.5">{role}</strong>
                {profile?.full_name || user.email}
              </span>
              <button
                onClick={() => onSignOut?.()}
                className="font-button text-button text-primary bg-surface-card border border-hairline px-4 py-2.5 rounded-lg hover:bg-surface-strong transition-colors"
              >
                Log Out
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => onOpenAuth?.('login')}
                className="font-button text-button text-primary bg-surface-card border border-hairline px-5 py-2.5 rounded-lg hover:bg-surface-strong transition-colors"
              >
                Log In
              </button>
              {isSupabaseAuth ? (
                <button
                  onClick={() => onOpenAuth?.('signup')}
                  className="font-button text-button text-on-primary bg-primary px-5 py-2.5 rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1 shadow-sm"
                >
                  <span>Sign Up</span>
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>
              ) : (
                <button
                  onClick={() => handleNav('/search')}
                  className="font-button text-button text-on-primary bg-primary px-5 py-2.5 rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1 shadow-sm"
                >
                  <span>Get Started</span>
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="lg:hidden p-2 text-primary rounded-lg hover:bg-surface-variant transition-colors"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation"
        >
          <span className="material-symbols-outlined text-2xl">
            {mobileMenuOpen ? 'close' : 'menu'}
          </span>
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <nav id="mobile-navigation" aria-label="Mobile navigation" className="lg:hidden border-t border-hairline bg-surface-card px-lg py-md shadow-lg flex flex-col gap-sm animate-fadeIn">
          {navItems.map((item) => (
            <NavLink
              key={item.label}
              to={item.path}
              end={item.end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) => {
                const active = isItemActive(item, isActive)
                return `text-left font-button text-button py-2.5 px-3 rounded-lg transition-colors ${
                  active
                    ? 'bg-primary text-on-primary font-bold'
                    : 'text-primary hover:bg-surface-variant'
                }`
              }}
            >
              {item.label}
            </NavLink>
          ))}
          <div className="pt-sm mt-xs border-t border-hairline flex flex-col gap-xs">
            {user ? (
              <>
                <p className="text-xs text-body-muted px-2 py-1">
                  Signed in as <strong className="text-primary">{profile?.full_name || user.email}</strong> ({role})
                </p>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false)
                    onSignOut?.()
                  }}
                  className="w-full text-center font-button text-button py-2.5 bg-background border border-hairline rounded-lg text-primary"
                >
                  Log Out
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false)
                    onOpenAuth?.('login')
                  }}
                  className="w-full text-center font-button text-button py-2.5 bg-background border border-hairline rounded-lg text-primary"
                >
                  Log In
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false)
                    if (isSupabaseAuth) onOpenAuth?.('signup')
                    else handleNav('/search')
                  }}
                  className="w-full text-center font-button text-button py-2.5 bg-primary text-on-primary rounded-lg font-bold"
                >
                  {isSupabaseAuth ? 'Sign Up' : 'Get Started'}
                </button>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  )
}
