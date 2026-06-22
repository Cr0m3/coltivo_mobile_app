import * as Keychain from 'react-native-keychain';

const SERVICE_NAME = 'com.coltivo.driverapp';

export async function getToken() {
  try {
    const credentials = await Keychain.getGenericPassword({service: SERVICE_NAME});
    return credentials ? credentials.password : null;
  } catch {
    return null;
  }
}

export async function setToken(token) {
  await Keychain.setGenericPassword('auth_token', token, {
    service: SERVICE_NAME,
    accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK,
  });
}

export async function removeToken() {
  await Keychain.resetGenericPassword({service: SERVICE_NAME});
}
