import AsyncStorage from '@react-native-async-storage/async-storage';
import {setSecureItem, getSecureItem, removeSecureItem} from './secureStorage';

const QUEUE_KEY = 'offline_queue';

// Monotonic counter guarantees uniqueness even for items enqueued within the
// same millisecond. The _id is a local queue key only (used for dedup/removal),
// not a security token, so a CSPRNG is unnecessary — and Hermes exposes no
// global `crypto`, so Web Crypto (crypto.getRandomValues) must not be used here.
let idCounter = 0;

function generateQueueId() {
  return (
    Date.now().toString(36) +
    (idCounter++ % 1296).toString(36).padStart(2, '0') +
    Math.random().toString(36).slice(2, 10)
  );
}

export async function getQueue() {
  try {
    // One-time migration: move queue from plain AsyncStorage to EncryptedStorage.
    const legacy = await AsyncStorage.getItem(QUEUE_KEY);
    if (legacy !== null) {
      await setSecureItem(QUEUE_KEY, legacy);
      await AsyncStorage.removeItem(QUEUE_KEY);
      return JSON.parse(legacy);
    }
    const raw = await getSecureItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function addToQueue(collection) {
  const queue = await getQueue();
  const _id = generateQueueId();
  queue.push({...collection, _id, _timestamp: Date.now()});
  await setSecureItem(QUEUE_KEY, JSON.stringify(queue));
  return queue.length;
}

export async function removeFromQueue(id) {
  const queue = await getQueue();
  // Support both new _id field and legacy _timestamp-based items
  const updated = queue.filter(item => (item._id ?? item._timestamp) !== id);
  await setSecureItem(QUEUE_KEY, JSON.stringify(updated));
  return updated;
}

export async function clearQueue() {
  await removeSecureItem(QUEUE_KEY);
}
