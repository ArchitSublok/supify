const rawEnv = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}

export const env = {
  API_BASE_URL: rawEnv.VITE_API_BASE_URL || '',
  EXTERNAL_REGISTRY_URL: rawEnv.VITE_EXTERNAL_REGISTRY_URL || 'https://api.gleif.org/api/v1/lei-records',
  COUNTRIES_API_URL: rawEnv.VITE_COUNTRIES_API_URL || 'https://restcountries.com/v3.1/name',
  SIMULATED_LATENCY_MS: Number(rawEnv.VITE_SIMULATED_LATENCY_MS) || 0,
  SUPABASE_URL: rawEnv.VITE_SUPABASE_URL || '',
  SUPABASE_PUBLISHABLE_KEY: rawEnv.VITE_SUPABASE_PUBLISHABLE_KEY || rawEnv.VITE_SUPABASE_ANON_KEY || '',
}
