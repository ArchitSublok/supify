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

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setUser(data?.session?.user ?? null)
      setAuthLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return
      setUser(session?.user ?? null)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return
    let active = true

    if (!user) {
      setProfile(null)
      setRoleState('buyer')
      return
    }

    fetchProfile(user.id).then((loaded) => {
      if (!active) return
      setProfile(loaded)
      const nextRole = loaded?.role && roles.includes(loaded.role) ? loaded.role : 'buyer'
      setRoleState(nextRole)
    })

    return () => { active = false }
  }, [user])

  const setRole = useCallback((nextRole) => {
    if (!roles.includes(nextRole) || isSupabaseConfigured) return
    setRoleState(nextRole)
    try {
      localStorage.setItem(ROLE_KEY, nextRole)
    } catch {}
  }, [])

  const cycleRole = useCallback(() => {
    if (isSupabaseConfigured) return
    setRoleState((current) => {
      const next = roles[(roles.indexOf(current) + 1) % roles.length]
      try {
        localStorage.setItem(ROLE_KEY, next)
      } catch {}
      return next
    })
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
    const safeRole = roles.includes(requestedRole) ? requestedRole : 'buyer'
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
      cycleRole,
      user,
      profile,
      authLoading,
      isSupabaseAuth: isSupabaseConfigured,
      signIn,
      signUp,
      signOut,
    }),
    [role, setRole, cycleRole, user, profile, authLoading, signIn, signUp, signOut],
  )

  return <UserRoleContext.Provider value={value}>{children}</UserRoleContext.Provider>
}
