import AsyncStorage from '@react-native-async-storage/async-storage';
import EncryptedStorage from 'react-native-encrypted-storage';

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

// Migrate any existing queue from unencrypted AsyncStorage to EncryptedStorage.
// Runs once per install upgrade; subsequent calls are no-ops.
async function migrateQueueIfNeeded() {
  try {
    const legacy = await AsyncStorage.getItem(QUEUE_KEY);
    if (legacy) {
      await EncryptedStorage.setItem(QUEUE_KEY, legacy);
      await AsyncStorage.removeItem(QUEUE_KEY);
    }
  } catch {
    // Migration best-effort; existing encrypted storage value takes precedence
  }
}

export async function getQueue() {
  try {
    await migrateQueueIfNeeded();
    const raw = await EncryptedStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function addToQueue(collection) {
  const queue = await getQueue();
  const _id = generateQueueId();
  queue.push({...collection, _id, _timestamp: Date.now()});
  await EncryptedStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  return queue.length;
}

export async function removeFromQueue(id) {
  const queue = await getQueue();
  // Support both new _id field and legacy _timestamp-based items
  const updated = queue.filter(item => (item._id ?? item._timestamp) !== id);
  await EncryptedStorage.setItem(QUEUE_KEY, JSON.stringify(updated));
  return updated;
}

export async function clearQueue() {
  await EncryptedStorage.removeItem(QUEUE_KEY);
}
