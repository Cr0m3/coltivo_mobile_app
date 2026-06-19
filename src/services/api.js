import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {DeviceEventEmitter} from 'react-native';

const api = axios.create({
  timeout: 15000,
});

// Inject baseURL and auth token on every request
api.interceptors.request.use(async config => {
  const serverUrl = await AsyncStorage.getItem('server_url');
  let baseSet = false;
  if (serverUrl) {
    try {
      const parsed = new URL(serverUrl);
      if (parsed.protocol === 'https:') {
        config.baseURL = serverUrl;
        baseSet = true;
      }
    } catch {
      // Invalid URL stored — reject below
    }
  }

  if (!baseSet) {
    return Promise.reject(new Error('No valid HTTPS server URL configured'));
  }

  const token = await AsyncStorage.getItem('auth_token');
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
      await AsyncStorage.multiRemove(['auth_token', 'auth_user']);
      DeviceEventEmitter.emit('session_expired');
    }
    return Promise.reject(error);
  },
);

export default api;
