import { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { Header } from '../shared/ui/Header'
import { Modal } from '../shared/ui/Modal'
import { Toast } from '../shared/ui/Toast'
import { FormField } from '../shared/ui/FormField'
import { PageSkeleton } from '../shared/ui/Skeleton'
import { supplierRepository } from '../shared/api/supplierRepository'
import { UserRoleContext, roleLabels } from '../entities/user/model/UserRoleContext'
import { ProtectedRoute } from './ProtectedRoute'
import { NotFound } from './NotFound'

// Named lazy loaders enable route-level code splitting AND hover/focus prefetching.
const loadLanding = () => import('../features/landing/ui/LandingScreen')
const loadSearch = () => import('../features/discovery/ui/SearchScreen')
const loadCompare = () => import('../features/comparison/ui/ComparisonScreen')
const loadProfile = () => import('../features/supplier-profile/ui/SupplierProfile')
const loadVerification = () => import('../features/verification-dashboard/ui/VerificationDashboard')
const loadTaskDetail = () => import('../features/verification-review/ui/VerificationTaskDetail')
const loadWorkspace = () => import('../features/supplier-onboarding')

const LandingScreen = lazy(() => loadLanding().then((m) => ({ default: m.LandingScreen })))
const SearchScreen = lazy(() => loadSearch().then((m) => ({ default: m.SearchScreen })))
const ComparisonScreen = lazy(() => loadCompare().then((m) => ({ default: m.ComparisonScreen })))
const SupplierProfile = lazy(() => loadProfile().then((m) => ({ default: m.SupplierProfile })))
const VerificationDashboard = lazy(() => loadVerification().then((m) => ({ default: m.VerificationDashboard })))
const VerificationTaskDetail = lazy(() => loadTaskDetail().then((m) => ({ default: m.VerificationTaskDetail })))

const WorkspaceLayout = lazy(() => loadWorkspace().then((m) => ({ default: m.WorkspaceLayout })))
const WorkspaceDashboard = lazy(() => loadWorkspace().then((m) => ({ default: m.WorkspaceDashboard })))
const OnboardingScreen = lazy(() => loadWorkspace().then((m) => ({ default: m.OnboardingScreen })))
const OnboardingStep = lazy(() => loadWorkspace().then((m) => ({ default: m.OnboardingStep })))
const PortfolioScreen = lazy(() => loadWorkspace().then((m) => ({ default: m.PortfolioScreen })))
const PortfolioAbout = lazy(() => loadWorkspace().then((m) => ({ default: m.PortfolioAbout })))
const PortfolioCapabilities = lazy(() => loadWorkspace().then((m) => ({ default: m.PortfolioCapabilities })))
const PortfolioEvidence = lazy(() => loadWorkspace().then((m) => ({ default: m.PortfolioEvidence })))

const ROLE_OPTIONS = Object.entries(roleLabels).map(([value, label]) => ({ value, label }))
const ROUTE_PREFETCHERS = {
  '/': loadLanding,
  '/search': () => { loadSearch(); supplierRepository.prefetch() },
  '/compare': () => { loadCompare(); supplierRepository.prefetch() },
  '/verification': () => { loadVerification(); supplierRepository.prefetch() },
  '/supplier': loadWorkspace,
}

export default function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const userSession = useContext(UserRoleContext)
  const [toast, setToast] = useState(null)
  const [authModalMode, setAuthModalMode] = useState(null)
  const [selectedRole, setSelectedRole] = useState(userSession?.role || 'buyer')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authFullName, setAuthFullName] = useState('')
  const [authError, setAuthError] = useState('')
  const [authSubmitting, setAuthSubmitting] = useState(false)
  const toastTimer = useRef(null)

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [location.pathname])
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ message, type })
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }, [])

  const handleNavigate = useCallback((path) => {
    navigate(path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [navigate])

  const handlePrefetch = useCallback((path) => {
    ROUTE_PREFETCHERS[path]?.()
  }, [])

  const handleOpenSupplier = useCallback((id) => handleNavigate(`/suppliers/${id}`), [handleNavigate])
  const handleOpenVerification = useCallback((id) => handleNavigate(`/verification?supplier=${id}`), [handleNavigate])
  const handleBackToSearch = useCallback(() => handleNavigate('/search'), [handleNavigate])
  const handleOpenAuth = useCallback((mode) => {
    setAuthError('')
    if (mode === 'signup') {
      setSelectedRole((current) => (current === 'verifier' ? 'buyer' : current))
    }
    setAuthModalMode(mode)
  }, [])

  const handleSignOut = useCallback(async () => {
    await userSession?.signOut?.()
    showToast('Signed out of Supify.', 'info')
  }, [userSession, showToast])

  const handleAuthSubmit = useCallback(async (e) => {
    e.preventDefault()
    setAuthError('')

    if (!userSession?.isSupabaseAuth) {
      userSession?.setRole?.(selectedRole)
      setAuthModalMode(null)
      showToast(`Welcome back to Supify! Logged in as ${selectedRole}.`)
      return
    }

    setAuthSubmitting(true)
    try {
      if (authModalMode === 'signup') {
        const result = await userSession.signUp({
          email: authEmail.trim(),
          password: authPassword,
          fullName: authFullName,
          role: selectedRole,
        })
        setAuthModalMode(null)
        setAuthPassword('')
        if (result.needsEmailConfirmation) {
          showToast('Account created! Confirm your email, then log in.', 'info')
        } else {
          showToast(`Account created! Signed in as ${roleLabels[selectedRole] || selectedRole}.`)
        }
      } else {
        const result = await userSession.signIn({
          email: authEmail.trim(),
          password: authPassword,
        })
        const resolvedRole = result.profile?.role || 'buyer'
        setAuthModalMode(null)
        setAuthPassword('')
        showToast(`Welcome back! Signed in as ${roleLabels[resolvedRole] || resolvedRole}.`)
      }
    } catch (err) {
      setAuthError(err?.message || 'Authentication failed. Please check your credentials.')
    } finally {
      setAuthSubmitting(false)
    }
  }, [userSession, selectedRole, authModalMode, authEmail, authPassword, authFullName, showToast])

  const handleChangeRole = useCallback((nextRole) => {
    userSession?.setRole?.(nextRole)
    setSelectedRole(nextRole)
    showToast(`Switched active role to ${roleLabels[nextRole] || nextRole}.`, 'info')
  }, [userSession, showToast])

  const activeRole = useMemo(() => userSession?.role || 'buyer', [userSession?.role])
  const isSupabaseAuth = Boolean(userSession?.isSupabaseAuth)

  return (
    <div className="flex flex-col min-h-screen bg-background text-on-background">
      <Header
        currentPath={location.pathname}
        onNavigate={handleNavigate}
        onPrefetch={handlePrefetch}
        onOpenAuth={handleOpenAuth}
        onSignOut={handleSignOut}
        user={userSession?.user}
        profile={userSession?.profile}
        isSupabaseAuth={isSupabaseAuth}
        role={activeRole}
        roleOptions={ROLE_OPTIONS}
        onChangeRole={handleChangeRole}
      />

      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/" element={<LandingScreen onNavigate={handleNavigate} onOpenAuth={handleOpenAuth} onShowToast={showToast} />} />
          <Route path="/search" element={<SearchScreen onOpenSupplier={handleOpenSupplier} />} />
          <Route path="/solutions" element={<SearchScreen onOpenSupplier={handleOpenSupplier} />} />
          <Route path="/discovery" element={<SearchScreen onOpenSupplier={handleOpenSupplier} />} />
          <Route path="/compare" element={<ComparisonScreen onShowToast={showToast} />} />
          <Route
            path="/suppliers/:supplierId"
            element={<SupplierProfile onBack={handleBackToSearch} onShowToast={showToast} onOpenVerification={handleOpenVerification} />}
          />
          <Route path="/verification" element={<VerificationDashboard onShowToast={showToast} />} />
          <Route path="/verify" element={<VerificationDashboard onShowToast={showToast} />} />
          <Route path="/verifier/queue" element={<Navigate to="/verification?tab=queue" replace />} />
          <Route
            path="/verifier/task/:taskId"
            element={<ProtectedRoute requiredRole="verifier"><VerificationTaskDetail /></ProtectedRoute>}
          />
          <Route path="/supplier" element={<WorkspaceLayout />}>
            <Route index element={<WorkspaceDashboard />} />
            <Route path="onboarding" element={<OnboardingScreen />}>
              <Route index element={<Navigate to="organisation" replace />} />
              <Route path=":step" element={<OnboardingStep />} />
            </Route>
            <Route path="portfolio" element={<PortfolioScreen />}>
              <Route index element={<PortfolioAbout />} />
              <Route path="capabilities" element={<PortfolioCapabilities />} />
              <Route path="evidence" element={<PortfolioEvidence />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <Modal
        isOpen={Boolean(authModalMode)}
        onClose={() => { setAuthModalMode(null); setAuthError('') }}
        title={authModalMode === 'login' ? 'Log In to Supify' : 'Create Supify Account'}
      >
        <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4 text-sm">
          {authError && (
            <p role="alert" className="text-xs font-medium text-brand-coral bg-brand-coral/10 border border-brand-coral/30 rounded-lg px-3 py-2">
              {authError}
            </p>
          )}
          {isSupabaseAuth && authModalMode === 'signup' && (
            <FormField
              name="fullName"
              label="Full Name"
              type="text"
              value={authFullName}
              onChange={(e) => setAuthFullName(e.target.value)}
              placeholder="Aarav Sharma"
            />
          )}
          <FormField
            name="email"
            label="Work Email"
            type="email"
            required
            value={authEmail}
            onChange={(e) => setAuthEmail(e.target.value)}
            placeholder="procurement@enterprise.com"
          />
          <FormField
            name="password"
            label="Password"
            type="password"
            required
            value={authPassword}
            onChange={(e) => setAuthPassword(e.target.value)}
            placeholder="••••••••••••"
          />
          {(!isSupabaseAuth || authModalMode === 'signup') && (
            <FormField
              name="role"
              label={authModalMode === 'signup' ? 'Account Role' : 'Login as'}
              options={authModalMode === 'signup' ? ['buyer', 'supplier'] : ['buyer', 'supplier', 'verifier']}
              value={authModalMode === 'signup' && selectedRole === 'verifier' ? 'buyer' : selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
            />
          )}
          <button
            type="submit"
            disabled={authSubmitting}
            className="font-button text-button bg-primary text-on-primary py-3 rounded-xl hover:opacity-90 font-bold shadow-md mt-2 disabled:opacity-60"
          >
            {authSubmitting
              ? 'Please wait…'
              : authModalMode === 'login'
                ? 'Log In'
                : 'Sign Up Free'}
          </button>
          <p className="text-xs text-center text-body-muted">
            {authModalMode === 'login' ? (
              <>
                New to Supify?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('')
                    setSelectedRole((current) => (current === 'verifier' ? 'buyer' : current))
                    setAuthModalMode('signup')
                  }}
                  className="text-brand-teal font-semibold hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setAuthError(''); setAuthModalMode('login') }}
                  className="text-brand-teal font-semibold hover:underline"
                >
                  Log in
                </button>
              </>
            )}
          </p>
        </form>
      </Modal>
    </div>
  )
}
