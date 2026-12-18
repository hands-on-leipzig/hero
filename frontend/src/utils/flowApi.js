/**
 * FLOW's API base. VITE_FLOW_API_URL wins; otherwise the FLOW tier that matches this
 * host (dev./test./production; localhost uses dev).
 */
export function flowApiBase() {
  if (import.meta.env.VITE_FLOW_API_URL) return String(import.meta.env.VITE_FLOW_API_URL).replace(/\/$/, '')
  const host = window.location.hostname
  const tier = host.startsWith('dev.') || host === 'localhost' || host === '127.0.0.1'
    ? 'dev.'
    : host.startsWith('test.') ? 'test.' : ''
  return `https://${tier}flow.hands-on-technology.org/api`
}
