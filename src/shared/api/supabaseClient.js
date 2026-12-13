import { createClient } from '@supabase/supabase-js'
import { env } from '../config/env'

const isTestEnv =
  typeof import.meta !== 'undefined' &&
  (import.meta.env?.MODE === 'test' || Boolean(import.meta.env?.VITEST))

export const isSupabaseConfigured = Boolean(
  !isTestEnv && env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY,
)

export const supabase = isSupabaseConfigured
  ? createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY)
  : null
