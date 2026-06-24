import EncryptedStorage from 'react-native-encrypted-storage';

const SECURE_KEYS = ['auth_token', 'auth_user'];

export function isSecureKey(key) {
  return SECURE_KEYS.includes(key);
}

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
    // Key may not exist
  }
}

export async function removeSecureItems(keys) {
  await Promise.all(keys.map(k => removeSecureItem(k)));
}
