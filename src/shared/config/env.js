export const env = {
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL || '',
  EXTERNAL_REGISTRY_URL: import.meta.env.VITE_EXTERNAL_REGISTRY_URL || 'https://api.gleif.org/api/v1/lei-records',
  COUNTRIES_API_URL: import.meta.env.VITE_COUNTRIES_API_URL || 'https://restcountries.com/v3.1/name',
  SIMULATED_LATENCY_MS: Number(import.meta.env.VITE_SIMULATED_LATENCY_MS) || 0,
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || '',
  SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '',
}
