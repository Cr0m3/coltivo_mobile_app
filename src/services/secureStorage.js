import EncryptedStorage from 'react-native-encrypted-storage';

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
    // Key may not exist — safe to ignore
  }
}

export async function removeSecureItems(keys) {
  for (const key of keys) {
    await removeSecureItem(key);
  }
}
