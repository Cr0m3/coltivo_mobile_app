import EncryptedStorage from 'react-native-encrypted-storage';

// Wrapper for storing sensitive data in the OS keychain/keystore.
// server_url is included because a tampered URL pointing to a rogue *.coltivo.de
// subdomain could be used to intercept credentials on a rooted device.
export const SECURE_KEYS = ['auth_token', 'auth_user', 'server_url', 'cached_routes', 'offline_queue'];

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
