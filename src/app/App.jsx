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
  const handleOpenAuth = useCallback((mode) => setAuthModalMode(mode), [])

  const handleChangeRole = useCallback((nextRole) => {
    userSession?.setRole?.(nextRole)
    setSelectedRole(nextRole)
    showToast(`Switched active role to ${roleLabels[nextRole] || nextRole}.`, 'info')
  }, [userSession, showToast])

  const activeRole = useMemo(() => userSession?.role || 'buyer', [userSession?.role])

  return (
    <div className="flex flex-col min-h-screen bg-background text-on-background">
      <Header
        currentPath={location.pathname}
        onNavigate={handleNavigate}
        onPrefetch={handlePrefetch}
        onOpenAuth={handleOpenAuth}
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
          <Route path="/compare" element={<ComparisonScreen />} />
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
        onClose={() => setAuthModalMode(null)}
        title={authModalMode === 'login' ? 'Log In to Supify' : 'Create Supify Account'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            userSession?.setRole?.(selectedRole)
            setAuthModalMode(null)
            showToast(`Welcome back to Supify! Logged in as ${selectedRole}.`)
          }}
          className="flex flex-col gap-4 text-sm"
        >
          <FormField name="email" label="Work Email" type="email" required placeholder="procurement@enterprise.com" />
          <FormField name="password" label="Password" type="password" required placeholder="••••••••••••" />
          <FormField name="role" label="Login as" options={['buyer', 'supplier', 'verifier']} value={selectedRole} onChange={(e) => setSelectedRole(e.target.value)} />
          <button type="submit" className="font-button text-button bg-primary text-on-primary py-3 rounded-xl hover:opacity-90 font-bold shadow-md mt-2">
            {authModalMode === 'login' ? 'Log In' : 'Sign Up Free'}
          </button>
        </form>
      </Modal>
    </div>
  )
}
