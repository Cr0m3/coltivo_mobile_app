import axios from 'axios';
import {DeviceEventEmitter} from 'react-native';
import {getSecureItem, removeSecureItem} from './secureStorage';

const ALLOWED_SERVER_HOSTNAME_RE = /^(app\.coltivo\.de|[a-z0-9-]+\.coltivo\.de)$/;

const api = axios.create({
  timeout: 15000,
});

// Inject baseURL and auth token on every request
api.interceptors.request.use(async config => {
  const serverUrl = await getSecureItem('server_url');
  if (serverUrl) {
    // Re-validate at read time: must be a trusted HTTPS coltivo.de URL.
    // This prevents a tampered AsyncStorage value (e.g. on a rooted device)
    // from redirecting API traffic to an attacker-controlled server.
    try {
      const parsed = new URL(serverUrl);
      if (
        parsed.protocol === 'https:' &&
        ALLOWED_SERVER_HOSTNAME_RE.test(parsed.hostname)
      ) {
        config.baseURL = serverUrl;
      }
    } catch {
      // Invalid URL stored — skip setting baseURL
    }
  }

  const token = await getSecureItem('auth_token');
  if (token) {
    config.headers['x-auth-token'] = token;
  }

  return config;
});

// On 401, clear token (caller handles navigation to Login)
api.interceptors.response.use(
  response => response,
  async error => {
    if (error.response?.status === 401) {
      await removeSecureItem('auth_token');
      await removeSecureItem('auth_user');
      DeviceEventEmitter.emit('session_expired');
    }
    return Promise.reject(error);
  },
);

export default api;
