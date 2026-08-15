/**
 * Shared server URL validation helpers.
 *
 * Used both by the QR-scan config flow (LoginScreen) and by the API
 * request interceptor (api.js) so that the same allowlist is enforced
 * at every point where a server URL is accepted or used.
 */

export function isAllowedServerHostname(hostname) {
  return hostname === 'app.coltivo.de' || hostname.endsWith('.coltivo.de');
}
