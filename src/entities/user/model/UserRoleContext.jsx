import { createContext, useCallback, useMemo, useState } from 'react'

export const UserRoleContext = createContext(null)

const ROLE_KEY = 'currentUserRole'

export const roleLabels = {
  buyer: 'Buyer',
  supplier: 'Supplier',
  verifier: 'Verifier',
}

const roles = Object.keys(roleLabels)

function readStoredRole() {
  try {
    const saved = localStorage.getItem(ROLE_KEY)
    return saved && roles.includes(saved) ? saved : 'buyer'
  } catch {
    return 'buyer'
  }
}

export function UserRoleProvider({ children }) {
  const [role, setRoleState] = useState(readStoredRole)

  const setRole = useCallback((nextRole) => {
    if (!roles.includes(nextRole)) return
    setRoleState(nextRole)
    try {
      localStorage.setItem(ROLE_KEY, nextRole)
    } catch {}
  }, [])

  const cycleRole = useCallback(() => {
    setRoleState((current) => {
      const next = roles[(roles.indexOf(current) + 1) % roles.length]
      try {
        localStorage.setItem(ROLE_KEY, next)
      } catch {}
      return next
    })
  }, [])

  const value = useMemo(() => ({ role, setRole, cycleRole }), [role, setRole, cycleRole])

  return <UserRoleContext.Provider value={value}>{children}</UserRoleContext.Provider>
}
