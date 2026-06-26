import EncryptedStorage from 'react-native-encrypted-storage';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SENSITIVE_KEYS = new Set(['auth_token', 'auth_user']);

export async function secureSetItem(key, value) {
  if (SENSITIVE_KEYS.has(key)) {
    await EncryptedStorage.setItem(key, value);
  } else {
    await AsyncStorage.setItem(key, value);
  }
}

export async function secureGetItem(key) {
  if (SENSITIVE_KEYS.has(key)) {
    return await EncryptedStorage.getItem(key);
  }
  return await AsyncStorage.getItem(key);
}

export async function secureRemoveItem(key) {
  if (SENSITIVE_KEYS.has(key)) {
    try {
      await EncryptedStorage.removeItem(key);
    } catch {
      // Item may not exist
    }
  } else {
    await AsyncStorage.removeItem(key);
  }
}

export async function secureMultiRemove(keys) {
  const sensitiveKeys = keys.filter(k => SENSITIVE_KEYS.has(k));
  const regularKeys = keys.filter(k => !SENSITIVE_KEYS.has(k));

  await Promise.all([
    ...sensitiveKeys.map(k =>
      EncryptedStorage.removeItem(k).catch(() => {}),
    ),
    regularKeys.length > 0
      ? AsyncStorage.multiRemove(regularKeys)
      : Promise.resolve(),
  ]);
}
