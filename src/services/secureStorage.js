import EncryptedStorage from 'react-native-encrypted-storage';

const SENSITIVE_KEYS = new Set(['auth_token', 'auth_user']);

export async function getSecureItem(key) {
  try {
    return await EncryptedStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setSecureItem(key, value) {
  await EncryptedStorage.setItem(key, value);
}

export async function removeSecureItem(key) {
  try {
    await EncryptedStorage.removeItem(key);
  } catch {
    // item may not exist
  }
}

export async function removeSecureItems(keys) {
  await Promise.all(keys.map(k => removeSecureItem(k)));
}

export function isSensitiveKey(key) {
  return SENSITIVE_KEYS.has(key);
}
