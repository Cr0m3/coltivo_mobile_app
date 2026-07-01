import * as Keychain from 'react-native-keychain';

const AUTH_SERVICE = 'coltivo_auth';

export async function getAuthToken() {
  try {
    const credentials = await Keychain.getGenericPassword({service: AUTH_SERVICE});
    return credentials ? credentials.password : null;
  } catch {
    return null;
  }
}

export async function setAuthToken(token) {
  await Keychain.setGenericPassword('token', token, {service: AUTH_SERVICE});
}

export async function clearAuthToken() {
  try {
    await Keychain.resetGenericPassword({service: AUTH_SERVICE});
  } catch {
    // no-op if nothing stored
  }
}
