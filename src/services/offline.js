import AsyncStorage from '@react-native-async-storage/async-storage';

const QUEUE_KEY = 'offline_queue';

function generateId() {
  const timestamp = Date.now().toString(36);
  const arr = new Uint8Array(12);
  if (typeof global.crypto?.getRandomValues === 'function') {
    global.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
  return `${timestamp}-${hex}`;
}

function safeParse(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function getQueue() {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  return raw ? safeParse(raw) : [];
}

export async function addToQueue(collection) {
  const queue = await getQueue();
  const _id = generateId();
  queue.push({...collection, _id, _timestamp: Date.now()});
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  return queue.length;
}

export async function removeFromQueue(id) {
  const queue = await getQueue();
  // Support both new _id field and legacy _timestamp-based items
  const updated = queue.filter(item => (item._id ?? item._timestamp) !== id);
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(updated));
  return updated;
}

export async function clearQueue() {
  await AsyncStorage.removeItem(QUEUE_KEY);
}
