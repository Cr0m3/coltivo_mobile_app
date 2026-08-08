// Allowed server hostnames for Coltivo API calls.
// Accepts the primary app domain or any *.coltivo.de subdomain.
export function isAllowedServerHostname(hostname) {
  return hostname === 'app.coltivo.de' || hostname.endsWith('.coltivo.de');
}
