import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './api';
import {getQueue, removeFromQueue} from './offline';
import {getSecureItem} from './secureStorage';

const OBJECT_ID_RE = /^[a-fA-F0-9]{24}$/;

function isValidQueuePayload(payload, authenticatedUserId) {
  if (!OBJECT_ID_RE.test(payload.bin)) return false;
  if (!OBJECT_ID_RE.test(payload.route)) return false;
  if (typeof payload.fillPercentage !== 'number') return false;
  if (authenticatedUserId && payload.driver !== authenticatedUserId) return false;
  return true;
}

/**
 * Flush the offline queue to the server, then refresh route cache.
 * Returns { synced, failed, errors }
 */
export async function syncOfflineQueue() {
  const queue = await getQueue();
  if (queue.length === 0) {
    return {synced: 0, failed: 0, errors: []};
  }

  let authenticatedUserId = null;
  const userRaw = await getSecureItem('auth_user');
  if (userRaw) {
    try {
      authenticatedUserId = JSON.parse(userRaw)._id ?? null;
    } catch { /* corrupted — skip driver check */ }
  }

  let synced = 0;
  let failed = 0;
  const errors = [];

  for (const item of queue) {
    try {
      const {_id, _timestamp, ...payload} = item;
      if (!isValidQueuePayload(payload, authenticatedUserId)) {
        await removeFromQueue(_id ?? _timestamp);
        failed++;
        errors.push('Rejected: invalid or tampered queue item');
        continue;
      }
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

  return {synced, failed, errors};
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
