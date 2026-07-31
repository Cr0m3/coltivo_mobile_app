import axios from 'axios';
import {DeviceEventEmitter} from 'react-native';
import {getSecureItem, removeSecureItem} from './secureStorage';

const api = axios.create({
  timeout: 15000,
});

// Inject baseURL and auth token on every request
api.interceptors.request.use(async config => {
  const [serverUrl, token] = await Promise.all([
    getSecureItem('server_url'),
    getSecureItem('auth_token'),
  ]);

  if (serverUrl) {
    // Only allow HTTPS URLs as the base
    try {
      const parsed = new URL(serverUrl);
      if (parsed.protocol === 'https:') {
        config.baseURL = serverUrl;
      }
    } catch {
      // Invalid URL stored — skip setting baseURL
    }
  }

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
