import { env } from '../config/env'
import { fetchJson } from './httpClient'

const COUNTRY_ALIASES = {
  IN: 'India',
  US: 'United States',
  USA: 'United States',
  UK: 'United Kingdom',
  DE: 'Germany',
  SG: 'Singapore',
  JP: 'Japan',
  SE: 'Sweden',
  CA: 'Canada',
}

const countryCache = new Map()

export function extractCountryName(location = '') {
  const parts = String(location).split(',').map((s) => s.trim()).filter(Boolean)
  const last = parts[parts.length - 1] || ''
  return COUNTRY_ALIASES[last.toUpperCase()] || last
}

/**
 * Queries the public GLEIF Legal Entity Identifier (LEI) API for corporate entity matches.
 * Returns normalized matches without leaking third-party wire shapes to UI components.
 */
export async function lookupLegalEntity(legalName, { signal } = {}) {
  const cleaned = String(legalName || '').trim()
  if (!cleaned) return { status: 'no_match', provider: 'GLEIF LEI Registry', checkedAt: new Date().toISOString(), records: [] }

  const query = encodeURIComponent(cleaned.split(' ').slice(0, 3).join(' '))
  const url = `${env.EXTERNAL_REGISTRY_URL}?filter[entity.legalName]=${query}&page[size]=3`
  const payload = await fetchJson(url, { signal, timeoutMs: 7000, retries: 1 })
  const rows = Array.isArray(payload?.data) ? payload.data : []

  const records = rows.map((item) => ({
    lei: item.id,
    name: item.attributes?.entity?.legalName?.name || 'Unknown entity',
    status: item.attributes?.entity?.status || 'UNKNOWN',
    jurisdiction: item.attributes?.entity?.jurisdiction || '—',
    city: item.attributes?.entity?.legalAddress?.city || '—',
  }))

  return {
    status: records.length > 0 ? 'matched' : 'no_match',
    provider: 'GLEIF LEI Registry',
    checkedAt: new Date().toISOString(),
    records,
  }
}

/**
 * Enriches supplier location with live country metadata from REST Countries API (cached in memory).
 */
export async function lookupCountryMetadata(location, { signal } = {}) {
  const country = extractCountryName(location)
  if (!country) return null
  const key = country.toLowerCase()
  if (countryCache.has(key)) return countryCache.get(key)

  const url = `${env.COUNTRIES_API_URL}/${encodeURIComponent(country)}?fields=name,cca2,region,currencies,timezones`
  const data = await fetchJson(url, { signal, timeoutMs: 6000, retries: 1 })
  const entry = Array.isArray(data) ? data[0] : data
  if (!entry) return null

  const currencies = entry.currencies
    ? Object.entries(entry.currencies).map(([code, info]) => `${code}${info?.symbol ? ` (${info.symbol})` : ''}`)
    : []

  const normalized = {
    name: entry.name?.common || country,
    code: entry.cca2 || '—',
    region: entry.region || '—',
    currencies,
    timezone: entry.timezones?.[0] || '—',
    provider: 'REST Countries API',
  }
  countryCache.set(key, normalized)
  return normalized
}

export function clearExternalRegistryCache() {
  countryCache.clear()
}
