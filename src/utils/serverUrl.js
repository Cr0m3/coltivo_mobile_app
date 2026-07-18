// Shared server URL validation — used in LoginScreen (QR scan) and api.js (every request).
// Any HTTPS URL on app.coltivo.de or a *.coltivo.de subdomain is trusted.
export function isAllowedServerHostname(hostname) {
  return hostname === 'app.coltivo.de' || hostname.endsWith('.coltivo.de');
}
