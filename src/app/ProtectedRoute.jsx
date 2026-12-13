import { useContext } from 'react'
import { UserRoleContext, roleLabels } from '../entities/user/model/UserRoleContext'
import { PageSkeleton } from '../shared/ui/Skeleton'

export function ProtectedRoute({ requiredRole, children }) {
  const session = useContext(UserRoleContext)
  if (session?.authLoading) return <PageSkeleton />

  const activeRole = session?.role || 'buyer'

  if (activeRole === requiredRole) return children

  return (
    <main className="flex-grow max-w-container-max mx-auto px-lg py-16 flex items-center justify-center">
      <div className="bg-surface-card border border-hairline rounded-2xl p-8 text-center max-w-md space-y-3 shadow-sm">
        <span aria-hidden="true" className="text-3xl">⊘</span>
        <h2 className="font-title-lg text-lg font-bold text-primary">{roleLabels[requiredRole]} access required</h2>
        <p className="text-sm text-body-muted">
          {session?.isSupabaseAuth
            ? `You are currently signed in as ${roleLabels[activeRole]}. Log in with a ${roleLabels[requiredRole]} account to open this console.`
            : `You are currently acting as ${roleLabels[activeRole]}. Switch your active role to open this console.`}
        </p>
        {!session?.isSupabaseAuth && session?.setRole && (
          <button className="workspace-primary" onClick={() => session.setRole(requiredRole)}>
            Continue as {roleLabels[requiredRole]}
          </button>
        )}
      </div>
    </main>
  )
}
