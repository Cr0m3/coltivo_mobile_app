import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {DeviceEventEmitter} from 'react-native';
import {getSecureItem, removeSecureItem} from './secureStorage';

// Mirror the hostname check from LoginScreen so a tampered server_url in
// AsyncStorage cannot silently redirect API calls (and auth tokens) to an
// arbitrary host.
function isAllowedServerHostname(hostname) {
  return hostname === 'app.coltivo.de' || hostname.endsWith('.coltivo.de');
}

const api = axios.create({
  timeout: 15000,
});

// Inject baseURL and auth token on every request
api.interceptors.request.use(async config => {
  const serverUrl = await AsyncStorage.getItem('server_url');
  if (serverUrl) {
    // Require HTTPS and an approved Coltivo hostname — matching the validation
    // applied when the URL is first written (QR scan in LoginScreen).
    try {
      const parsed = new URL(serverUrl);
      if (parsed.protocol === 'https:' && isAllowedServerHostname(parsed.hostname)) {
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
