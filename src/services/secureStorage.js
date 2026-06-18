import EncryptedStorage from 'react-native-encrypted-storage';

const KEYS = {
  AUTH_TOKEN: 'auth_token',
  AUTH_USER: 'auth_user',
};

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
  for (const key of keys) {
    await removeSecureItem(key);
  }
}

export {KEYS};
export default {getSecureItem, setSecureItem, removeSecureItem, removeSecureItems, KEYS};
