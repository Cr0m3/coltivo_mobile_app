const PRIVATE_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/,
  /^192\.168\.\d{1,3}\.\d{1,3}$/,
  /^0\.0\.0\.0$/,
  /^\[::1?\]$/,
  /^169\.254\.\d{1,3}\.\d{1,3}$/,
];

export function isPrivateHost(hostname) {
  return PRIVATE_HOSTNAME_PATTERNS.some(p => p.test(hostname));
}

export function validateServerUrl(url) {
  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch {
    return {valid: false, reason: 'invalid_url'};
  }

  if (parsed.protocol !== 'https:') {
    return {valid: false, reason: 'https_required'};
  }

  if (isPrivateHost(parsed.hostname)) {
    return {valid: false, reason: 'private_ip_blocked'};
  }

  if (parsed.username || parsed.password) {
    return {valid: false, reason: 'credentials_in_url'};
  }

  return {valid: true, url: parsed.origin};
}
