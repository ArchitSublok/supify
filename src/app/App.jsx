import { useContext, useEffect, useState } from 'react'
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { Header } from '../shared/ui/Header'
import { Modal } from '../shared/ui/Modal'
import { Toast } from '../shared/ui/Toast'
import { FormField } from '../shared/ui/FormField'
import { UserRoleContext, roleLabels } from '../entities/user/model/UserRoleContext'
import { LandingScreen } from '../features/landing/ui/LandingScreen'
import { SearchScreen } from '../features/discovery/ui/SearchScreen'
import { ComparisonScreen } from '../features/comparison/ui/ComparisonScreen'
import { SupplierProfile } from '../features/supplier-profile/ui/SupplierProfile'
import { VerificationDashboard } from '../features/verification-dashboard/ui/VerificationDashboard'
import { VerificationTaskDetail } from '../features/verification-review/ui/VerificationTaskDetail'
import { WorkspaceLayout, WorkspaceDashboard, OnboardingScreen, OnboardingStep,
  PortfolioScreen, PortfolioAbout, PortfolioCapabilities, PortfolioEvidence } from '../features/supplier-onboarding'
import { ProtectedRoute } from './ProtectedRoute'
import { NotFound } from './NotFound'

export default function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const userSession = useContext(UserRoleContext)
  const [toast, setToast] = useState(null)
  const [authModalMode, setAuthModalMode] = useState(null) // null | 'login' | 'signup'
  const [selectedRole, setSelectedRole] = useState(userSession?.role || 'buyer')

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [location.pathname])

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => {
      setToast(null)
    }, 4000)
  }

  const handleNavigate = (path) => {
    navigate(path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="flex flex-col min-h-screen bg-background text-on-background">
      <Header
        currentPath={location.pathname}
        onNavigate={handleNavigate}
        onOpenAuth={(mode) => setAuthModalMode(mode)}
        role={userSession?.role || 'buyer'}
        roleOptions={Object.entries(roleLabels).map(([value, label]) => ({ value, label }))}
        onChangeRole={(nextRole) => {
          userSession?.setRole?.(nextRole)
          setSelectedRole(nextRole)
          showToast(`Switched active role to ${roleLabels[nextRole] || nextRole}.`, 'info')
        }}
      />

      <Routes>
        <Route
  path="/"
  element={
    <LandingScreen
      onNavigate={handleNavigate}
      onOpenAuth={(mode) => setAuthModalMode(mode)}
      onShowToast={showToast}
    />
  }
/>
        <Route
          path="/search"
          element={<SearchScreen onOpenSupplier={(id) => handleNavigate(`/suppliers/${id}`)} />}
        />
        <Route
          path="/solutions"
          element={<SearchScreen onOpenSupplier={(id) => handleNavigate(`/suppliers/${id}`)} />}
        />
        <Route
          path="/discovery"
          element={<SearchScreen onOpenSupplier={(id) => handleNavigate(`/suppliers/${id}`)} />}
        />
        <Route
          path="/compare"
          element={<ComparisonScreen />}
        />
        <Route
          path="/suppliers/:supplierId"
          element={
            <SupplierProfile
              onBack={() => handleNavigate('/search')}
              onShowToast={showToast}
              onOpenVerification={(id) => handleNavigate(`/verification?supplier=${id}`)}
            />
          }
        />
        <Route
          path="/verification"
          element={
            <VerificationDashboard
              onOpenSupplier={(id) => handleNavigate(`/suppliers/${id}`)}
              onShowToast={showToast}
            />
          }
        />
        <Route
          path="/verify"
          element={
            <VerificationDashboard
              onOpenSupplier={(id) => handleNavigate(`/suppliers/${id}`)}
              onShowToast={showToast}
            />
          }
        />
        <Route
          path="/verifier/queue"
          element={
            <VerificationDashboard
              onOpenSupplier={(id) => handleNavigate(`/suppliers/${id}`)}
              onShowToast={showToast}
            />
          }
        />
        <Route
          path="/verifier/task/:taskId"
          element={
            <ProtectedRoute requiredRole="verifier">
              <VerificationTaskDetail />
            </ProtectedRoute>
          }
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

      {/* Toast Notification */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* Auth Modal */}
      <Modal
        isOpen={!!authModalMode}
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
          <FormField
            name="email"
            label="Work Email"
            type="email"
            required
            placeholder="procurement@enterprise.com"
          />
          <FormField
            name="password"
            label="Password"
            type="password"
            required
            placeholder="••••••••••••"
          />
          <FormField
            name="role"
            label="Login as"
            options={['buyer', 'supplier', 'verifier']}
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
          />
          <button
            type="submit"
            className="font-button text-button bg-primary text-on-primary py-3 rounded-xl hover:opacity-90 font-bold shadow-md mt-2"
          >
            {authModalMode === 'login' ? 'Log In' : 'Sign Up Free'}
          </button>
        </form>
      </Modal>
    </div>
  )
}
