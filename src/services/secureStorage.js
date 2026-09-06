import EncryptedStorage from 'react-native-encrypted-storage';

// Wrapper for storing sensitive data in the OS keychain/keystore.
// Non-sensitive data (language, server URL) stays in AsyncStorage.
export const SECURE_KEYS = ['auth_token', 'auth_user', 'cached_routes', 'offline_queue'];

export async function setSecureItem(key, value) {
  await EncryptedStorage.setItem(key, value);
}

export async function getSecureItem(key) {
  return EncryptedStorage.getItem(key);
}

export async function removeSecureItem(key) {
  await EncryptedStorage.removeItem(key);
}

export async function clearSecureItems() {
  await EncryptedStorage.clear();
}
