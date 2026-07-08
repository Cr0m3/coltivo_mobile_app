import {Alert, Platform, ToastAndroid} from 'react-native';

// Non-blocking confirmation notice. The app is Android-only in production,
// so this is a toast; the Alert fallback only serves iOS dev builds.
export function notify(message, long = false) {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, long ? ToastAndroid.LONG : ToastAndroid.SHORT);
  } else {
    Alert.alert(message);
  }
}
