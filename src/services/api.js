import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {DeviceEventEmitter} from 'react-native';
import {getSecureItem, removeSecureItem} from './secureStorage';

function isTrustedColtivoHost(hostname) {
  if (hostname === 'app.coltivo.de') {
    return true;
  }
  return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.coltivo\.de$/.test(hostname);
}

const api = axios.create({
  timeout: 15000,
});

// Inject baseURL and auth token on every request
api.interceptors.request.use(async config => {
  const serverUrl = await AsyncStorage.getItem('server_url');
  if (serverUrl) {
    // Require HTTPS and a trusted coltivo.de hostname — re-validates every request
    // to prevent a tampered AsyncStorage value from routing the auth token elsewhere.
    try {
      const parsed = new URL(serverUrl);
      if (parsed.protocol === 'https:' && isTrustedColtivoHost(parsed.hostname)) {
        config.baseURL = serverUrl;
      }
    } catch {
      // Invalid URL stored — skip setting baseURL
    }
  }

  // Only attach the auth token when we have confirmed a trusted destination.
  const token = await getSecureItem('auth_token');
  if (token && config.baseURL) {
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
