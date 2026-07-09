import React, {useEffect, useRef, useState} from 'react';
import {DeviceEventEmitter, StatusBar, StyleSheet, Text, View} from 'react-native';
import {NavigationContainer, DefaultTheme, DarkTheme} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import i18next from './src/i18n';
import {getSecureItem, removeSecureItem} from './src/services/secureStorage';
import {notify} from './src/services/notify';
import {useTheme} from './src/theme';

import LoginScreen from './src/screens/LoginScreen';
import RouteListScreen from './src/screens/RouteListScreen';
import RouteOverviewScreen from './src/screens/RouteOverviewScreen';
import ActiveRouteScreen from './src/screens/ActiveRouteScreen';
import {syncOfflineQueue} from './src/services/sync';

const Stack = createNativeStackNavigator();

// Returns true if the JWT has an exp claim that is already past (with 60s skew).
// Does not verify the signature — that is the server's job. This only prevents
// showing the authenticated screen when the token is obviously stale.
function isTokenExpired(token) {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64));
    return typeof payload.exp === 'number' && payload.exp < Math.floor(Date.now() / 1000) - 60;
  } catch {
    return false;
  }
}

function Splash({colors}) {
  return (
    <View style={[styles.splash, {backgroundColor: colors.primary}]}>
      <Text style={styles.splashTitle}>Coltivo</Text>
      <Text style={styles.splashSubtitle}>Driver</Text>
    </View>
  );
}

export default function App() {
  const [initialRoute, setInitialRoute] = useState(null);
  const wasConnected = useRef(null);
  const navigationRef = useRef(null);
  const {scheme, colors} = useTheme();

  // Restore stored language and determine initial screen before first render
  useEffect(() => {
    Promise.all([
      getSecureItem('auth_token'),
      AsyncStorage.getItem('app_language'),
    ]).then(([token, lang]) => {
      if (lang) {
        i18next.changeLanguage(lang);
      }
      const validToken = token && !isTokenExpired(token);
      if (!validToken && token) {
        await removeSecureItem('auth_token');
        await removeSecureItem('auth_user');
      }
      setInitialRoute(validToken ? 'RouteList' : 'Login');
    });
  }, []);

  // Navigate to Login when session expires (401)
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('session_expired', () => {
      navigationRef.current?.reset({index: 0, routes: [{name: 'Login'}]});
    });
    return () => sub.remove();
  }, []);

  // Auto-sync when connectivity is restored
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(async state => {
      const isNowConnected = !!state.isConnected;

      if (wasConnected.current === false && isNowConnected) {
        // Transitioned offline → online
        try {
          const {synced, failed} = await syncOfflineQueue();
          if (synced > 0) {
            notify(i18next.t('sync_success', {count: synced}));
          }
          if (failed > 0 && __DEV__) {
            console.warn(`[sync] ${failed} item(s) failed to sync.`);
          }
        } catch (err) {
          if (__DEV__) {
            console.warn('[sync] Sync error:', err);
          }
        }
      }

      wasConnected.current = isNowConnected;
    });

    return unsubscribe;
  }, []);

  const baseTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={colors.statusBarStyle}
        backgroundColor="transparent"
        translucent
      />
      {!initialRoute ? (
        <Splash colors={colors} />
      ) : (
        <NavigationContainer ref={navigationRef} theme={navTheme}>
          <Stack.Navigator
            initialRouteName={initialRoute}
            screenOptions={{
              headerShown: false,
              headerStyle: {backgroundColor: colors.surface},
              headerTintColor: colors.text,
              headerTitleStyle: {fontWeight: '700'},
            }}>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="RouteList" component={RouteListScreen} />
            {/* Titles are set (translated) by each screen via setOptions */}
            <Stack.Screen
              name="RouteOverview"
              component={RouteOverviewScreen}
              options={{headerShown: true, title: ''}}
            />
            <Stack.Screen
              name="ActiveRoute"
              component={ActiveRouteScreen}
              options={{headerShown: true, title: ''}}
            />
          </Stack.Navigator>
        </NavigationContainer>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  splashTitle: {
    fontSize: 40,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 1,
  },
  splashSubtitle: {
    fontSize: 18,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)',
    marginTop: 4,
    letterSpacing: 3,
    textTransform: 'uppercase',
  },
});
