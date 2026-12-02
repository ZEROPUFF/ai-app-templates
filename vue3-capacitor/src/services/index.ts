/**
 * External API access (spec 5.6). V1.0 generated apps may only call
 * keyless public HTTPS APIs — no API keys may be embedded in app source.
 * All network calls go through this module, never from components.
 */
export async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${url}`)
  }
  return (await response.json()) as T
}
