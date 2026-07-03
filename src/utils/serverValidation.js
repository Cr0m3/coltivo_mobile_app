const ALLOWED_SERVER_HOSTNAMES = ['.coltivo.de', 'app.coltivo.de'];

export function isAllowedServerHostname(hostname) {
  return ALLOWED_SERVER_HOSTNAMES.some(
    allowed => hostname === allowed || hostname.endsWith(allowed),
  );
}
