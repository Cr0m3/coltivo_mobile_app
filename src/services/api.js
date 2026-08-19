import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {DeviceEventEmitter} from 'react-native';
import {getSecureItem, removeSecureItem} from './secureStorage';

const api = axios.create({
  timeout: 15000,
});

// Mirrors the allowlist in LoginScreen.js — one-level *.coltivo.de subdomains only.
function isAllowedApiHostname(hostname) {
  if (hostname === 'app.coltivo.de') {
    return true;
  }
  const parts = hostname.split('.');
  return parts.length === 3 && parts[1] === 'coltivo' && parts[2] === 'de';
}

// Inject baseURL and auth token on every request
api.interceptors.request.use(async config => {
  const serverUrl = await AsyncStorage.getItem('server_url');
  if (serverUrl) {
    // Require HTTPS and a trusted Coltivo hostname; rejects tampered AsyncStorage values.
    try {
      const parsed = new URL(serverUrl);
      if (parsed.protocol === 'https:' && isAllowedApiHostname(parsed.hostname)) {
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
