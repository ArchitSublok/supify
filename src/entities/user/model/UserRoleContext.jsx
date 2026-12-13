import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../../../shared/api/supabaseClient'

export const UserRoleContext = createContext(null)

const ROLE_KEY = 'currentUserRole'

export const roleLabels = {
  buyer: 'Buyer',
  supplier: 'Supplier',
  verifier: 'Verifier',
}

const roles = Object.keys(roleLabels)
const SIGNUP_ROLES = ['buyer', 'supplier']

function readStoredRole() {
  if (isSupabaseConfigured) return 'buyer'
  try {
    const saved = localStorage.getItem(ROLE_KEY)
    return saved && roles.includes(saved) ? saved : 'buyer'
  } catch {
    return 'buyer'
  }
}

async function fetchProfile(userId) {
  if (!supabase || !userId) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', userId)
    .maybeSingle()
  if (error) return null
  return data
}

export function UserRoleProvider({ children }) {
  const [role, setRoleState] = useState(readStoredRole)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return
    let mounted = true
    let syncId = 0

    async function syncSession(session) {
      const currentId = ++syncId
      const nextUser = session?.user ?? null
      if (!nextUser) {
        if (!mounted || currentId !== syncId) return
        setUser(null)
        setProfile(null)
        setRoleState('buyer')
        setAuthLoading(false)
        return
      }

      setAuthLoading(true)
      const loaded = await fetchProfile(nextUser.id)
      if (!mounted || currentId !== syncId) return
      setUser(nextUser)
      setProfile(loaded)
      setRoleState(loaded?.role && roles.includes(loaded.role) ? loaded.role : 'buyer')
      setAuthLoading(false)
    }

    supabase.auth.getSession().then(({ data }) => syncSession(data?.session))

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      syncSession(session)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const setRole = useCallback((nextRole) => {
    if (!roles.includes(nextRole) || isSupabaseConfigured) return
    setRoleState(nextRole)
    try {
      localStorage.setItem(ROLE_KEY, nextRole)
    } catch {}
  }, [])

  const signIn = useCallback(async ({ email, password }) => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    const loaded = await fetchProfile(data.user?.id)
    setUser(data.user ?? null)
    setProfile(loaded)
    setRoleState(loaded?.role && roles.includes(loaded.role) ? loaded.role : 'buyer')
    return { user: data.user, profile: loaded }
  }, [])

  const signUp = useCallback(async ({ email, password, fullName = '', role: requestedRole = 'buyer' }) => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const safeRole = SIGNUP_ROLES.includes(requestedRole) ? requestedRole : 'buyer'
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName.trim(), role: safeRole } },
    })
    if (error) throw error
    if (data.session?.user) {
      const loaded = await fetchProfile(data.session.user.id)
      setUser(data.session.user)
      setProfile(loaded)
      setRoleState(loaded?.role && roles.includes(loaded.role) ? loaded.role : safeRole)
      return { user: data.session.user, profile: loaded, needsEmailConfirmation: false }
    }
    return { user: data.user, profile: null, needsEmailConfirmation: true }
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
    setRoleState('buyer')
  }, [])

  const value = useMemo(
    () => ({
      role,
      setRole,
      user,
      profile,
      authLoading,
      isSupabaseAuth: isSupabaseConfigured,
      signIn,
      signUp,
      signOut,
    }),
    [role, setRole, user, profile, authLoading, signIn, signUp, signOut],
  )

  return <UserRoleContext.Provider value={value}>{children}</UserRoleContext.Provider>
}
