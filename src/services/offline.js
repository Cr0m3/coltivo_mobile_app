import AsyncStorage from '@react-native-async-storage/async-storage';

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

// Serialise all read-modify-write operations so concurrent calls from
// ActiveRouteScreen (addToQueue) and syncOfflineQueue (removeFromQueue)
// cannot overwrite each other's writes.
let queueLock = Promise.resolve();

function withQueueLock(fn) {
  const next = queueLock.then(fn);
  // Swallow rejections on the lock chain so one failure doesn't dead-lock it.
  queueLock = next.catch(() => {});
  return next;
}

export async function getQueue() {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addToQueue(collection) {
  return withQueueLock(async () => {
    const queue = await getQueue();
    const _id = generateQueueId();
    queue.push({...collection, _id, _timestamp: Date.now()});
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    return queue.length;
  });
}

export function removeFromQueue(id) {
  return withQueueLock(async () => {
    const queue = await getQueue();
    // Support both new _id field and legacy _timestamp-based items
    const updated = queue.filter(item => (item._id ?? item._timestamp) !== id);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(updated));
    return updated;
  });
}

export async function clearQueue() {
  await AsyncStorage.removeItem(QUEUE_KEY);
}
