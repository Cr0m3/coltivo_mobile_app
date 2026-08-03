// Shared server-URL validation used by both the login flow and the API
// interceptor so that allowlist enforcement is not skipped at read time.

export function isAllowedServerHostname(hostname) {
  return hostname === 'app.coltivo.de' || hostname.endsWith('.coltivo.de');
}

/**
 * Return the URL string only if it is a valid, HTTPS, *.coltivo.de URL.
 * Returns null when the value is absent, malformed, non-HTTPS, or off-domain.
 */
export function validateServerUrl(raw) {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (!isAllowedServerHostname(parsed.hostname)) return null;
    return raw;
  } catch {
    return null;
  }
}
