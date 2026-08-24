import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './api';
import {getQueue, removeFromQueue} from './offline';
import {getSecureItem} from './secureStorage';

/**
 * Flush the offline queue to the server, then refresh route cache.
 * Returns { synced, failed, dropped, errors }
 */
export async function syncOfflineQueue() {
  const queue = await getQueue();
  if (queue.length === 0) {
    return {synced: 0, failed: 0, dropped: 0, errors: []};
  }

  // Only flush items attributed to the currently authenticated driver.
  // After a 401 (api.js:36) the token+user are cleared and the app resets
  // to Login; if a *different* driver signs in on the same device, syncing
  // the previous driver's queued items would POST them under the new
  // driver's token (and to whatever server_url now points at), corrupting
  // collection attribution and leaking the previous driver's GPS/notes
  // across users or organizations.
  const userRaw = await getSecureItem('auth_user');
  let currentUserId = null;
  if (userRaw) {
    try {
      currentUserId = JSON.parse(userRaw)?._id ?? null;
    } catch {
      currentUserId = null;
    }
  }
  if (!currentUserId) {
    return {synced: 0, failed: 0, dropped: 0, errors: []};
  }

  let synced = 0;
  let failed = 0;
  let dropped = 0;
  const errors = [];

  for (const item of queue) {
    const {_id, _timestamp, ...payload} = item;
    const itemDriver = payload.driver;

    // Discard cross-user leftovers instead of flushing them under the
    // wrong identity. Items lacking a driver id are treated as untrusted
    // and also dropped — every legit enqueue in ActiveRouteScreen sets it.
    if (!itemDriver || itemDriver !== currentUserId) {
      await removeFromQueue(_id ?? _timestamp);
      dropped++;
      continue;
    }

    try {
      await api.post('/collections/add', payload);
      await removeFromQueue(_id ?? _timestamp);
      synced++;
    } catch (err) {
      failed++;
      errors.push(err?.message || 'Unknown error');
    }
  }

  // Refresh route cache only if something was actually synced
  if (synced > 0) {
    await refreshRouteCache();
  }

  return {synced, failed, dropped, errors};
}

async function refreshRouteCache() {
  try {
    const userRaw = await getSecureItem('auth_user');
    if (!userRaw) {
      return;
    }
    let user;
    try {
      user = JSON.parse(userRaw);
    } catch {
      return;
    }
    const response = await api.get('/routes', {
      params: {driver: user._id, status: 'planned'},
    });
    await AsyncStorage.setItem('cached_routes', JSON.stringify(response.data));
  } catch {
    // Cache refresh is best-effort; don't throw
  }
}
