import EncryptedStorage from 'react-native-encrypted-storage';

// Wrapper for storing sensitive auth credentials in the OS keychain/keystore.
// Non-sensitive data (routes cache, language, server URL) stays in AsyncStorage.
export const SECURE_KEYS = ['auth_token', 'auth_user', 'server_url'];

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
