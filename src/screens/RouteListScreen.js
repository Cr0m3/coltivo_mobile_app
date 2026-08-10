import React, {useState, useEffect, useCallback, useMemo} from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import {WebView} from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import EncryptedStorage from 'react-native-encrypted-storage';
import NetInfo from '@react-native-community/netinfo';
import {useTranslation} from 'react-i18next';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import api from '../services/api';
import OfflineBanner from '../components/OfflineBanner';
import {getQueue} from '../services/offline';
import {getSecureItem, removeSecureItem} from '../services/secureStorage';
import {useTheme, type, radii, touchTarget} from '../theme';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
function sanitizeCssColor(color, fallback = '#1e7e34') {
  return HEX_COLOR_RE.test(color) ? color : fallback;
}

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    isFinite(lat) &&
    isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

const LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
const LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';

function buildMiniMapHTML(markers, primaryColor) {
  if (markers.length === 0) {
    return '';
  }
  // Sanitize: only use markers with valid numeric coordinates
  const safe = markers.filter(m => isValidCoord(m.lat, m.lng));
  if (safe.length === 0) {
    return '';
  }
  const safeColor = sanitizeCssColor(primaryColor);
  const markersJS = safe
    .map(
      (m, i) => `
      L.circleMarker([${Number(m.lat)}, ${Number(m.lng)}], {
        radius: ${i === 0 ? 7 : 5},
        fillColor: '${i === 0 ? safeColor : '#e74c3c'}',
        color: '#fff',
        weight: 2,
        fillOpacity: 1,
      }).addTo(map);`,
    )
    .join('');
  const polylinePoints = safe.map(m => `[${Number(m.lat)},${Number(m.lng)}]`).join(',');
  const boundsPoints = safe.map(m => `[${Number(m.lat)},${Number(m.lng)}]`).join(',');
  return `<!DOCTYPE html>
<html><head>
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src https://unpkg.com 'unsafe-inline'; style-src https://unpkg.com 'unsafe-inline'; img-src https://*.tile.openstreetmap.org; connect-src 'none'">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="${LEAFLET_CSS_SRI}" crossorigin="anonymous"/>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="${LEAFLET_JS_SRI}" crossorigin="anonymous"></script>
  <style>*{margin:0;padding:0;box-sizing:border-box}html,body,#map{width:100%;height:100%}</style>
</head><body>
  <div id="map"></div>
  <script>
    var map=L.map('map',{zoomControl:true,attributionControl:false,dragging:true,touchZoom:true,scrollWheelZoom:false,doubleClickZoom:true,boxZoom:false,keyboard:false});
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).addTo(map);
    ${markersJS}
    L.polyline([${polylinePoints}],{color:'${safeColor}',weight:2,opacity:0.8}).addTo(map);
    map.fitBounds([${boundsPoints}],{padding:[14,14]});
    map.on('dragstart',function(){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('dragStart');});
    map.on('dragend',function(){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('dragEnd');});
  </script>
</body></html>`;
}

function getMiniMapMarkers(route) {
  return (route.bins ?? [])
    .map(item => {
      const bin = item.bin ?? item;
      const lat = bin?.coordinates?.lat;
      const lng = bin?.coordinates?.lng;
      if (!isValidCoord(lat, lng)) {
        return null;
      }
      return {lat, lng};
    })
    .filter(Boolean);
}

export default function RouteListScreen({navigation}) {
  const {t} = useTranslation();
  const insets = useSafeAreaInsets();
  const {colors} = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [queueCount, setQueueCount] = useState(0);
  const [user, setUser] = useState(null);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOnline(!!state.isConnected);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    loadUser();
  }, []);

  async function loadUser() {
    const raw = await getSecureItem('auth_user');
    if (raw) {
      try {
        setUser(JSON.parse(raw));
      } catch {
        // Corrupted secure storage — treat as unauthenticated
      }
    }
  }

  const loadRoutes = useCallback(async () => {
    try {
      const netState = await NetInfo.fetch();
      const online = !!netState.isConnected;
      setIsOnline(online);

      if (online) {
        const userRaw = await getSecureItem('auth_user');
        let currentUser = null;
        if (userRaw) {
          try { currentUser = JSON.parse(userRaw); } catch { /* corrupted — skip driver filter */ }
        }
        const params = {status: 'planned'};
        if (currentUser?._id) {
          params.driver = currentUser._id;
        }
        const response = await api.get('/routes', {params});
        const data = response.data;
        setRoutes(data);
        await EncryptedStorage.setItem('cached_routes', JSON.stringify(data));
      } else {
        const cached = await EncryptedStorage.getItem('cached_routes');
        try { setRoutes(cached ? JSON.parse(cached) : []); } catch { setRoutes([]); }
      }
    } catch (err) {
      // Fall back to cache on error
      const cached = await EncryptedStorage.getItem('cached_routes');
      try { setRoutes(cached ? JSON.parse(cached) : []); } catch { setRoutes([]); }
    }

    const queue = await getQueue();
    setQueueCount(queue.length);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  // Reload whenever the screen regains focus (e.g. returning here after a
  // route was completed) so finished routes drop out of the list.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', loadRoutes);
    return unsubscribe;
  }, [navigation, loadRoutes]);

  function onRefresh() {
    setRefreshing(true);
    loadRoutes();
  }

  async function handleLogout() {
    Alert.alert(t('logout_title'), t('logout_confirm'), [
      {text: t('cancel'), style: 'cancel'},
      {
        text: t('logout'),
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.multiRemove(['server_url', 'saved_company_name']);
          await EncryptedStorage.removeItem('cached_routes');
          await removeSecureItem('auth_token');
          await removeSecureItem('auth_user');
          navigation.replace('Login');
        },
      },
    ]);
  }

  function renderRoute({item}) {
    const binCount = item.bins?.length ?? 0;
    const date = item.date
      ? new Date(item.date).toLocaleDateString()
      : t('no_date');
    const miniMarkers = getMiniMapMarkers(item);
    const miniMapHTML =
      isOnline && miniMarkers.length > 0
        ? buildMiniMapHTML(miniMarkers, colors.primary)
        : '';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.routeName}>{item.name || `Route #${item._id?.slice(-6)}`}</Text>
          <View style={[styles.statusBadge, styles[`status_${item.status}`] || styles.status_planned]}>
            <Text style={styles.statusText}>{item.status || 'planned'}</Text>
          </View>
        </View>
        <Text style={styles.cardMeta}>
          {t('bins', {count: binCount})} · {date}
        </Text>
        {item.notes ? <Text style={styles.cardNotes}>{item.notes}</Text> : null}
        {miniMapHTML ? (
          <View style={styles.miniMapContainer}>
            <WebView
              style={styles.miniMap}
              source={{html: miniMapHTML, baseUrl: 'https://unpkg.com'}}
              originWhitelist={['https://unpkg.com', 'https://tile.openstreetmap.org']}
              scrollEnabled={false}
              javaScriptEnabled
              domStorageEnabled
              mixedContentMode="never"
              onMessage={e => {
                if (e.nativeEvent.data === 'dragStart') setScrollEnabled(false);
                if (e.nativeEvent.data === 'dragEnd') setScrollEnabled(true);
              }}
            />
          </View>
        ) : null}
        <TouchableOpacity
          testID="route-open"
          style={styles.startButton}
          onPress={() => navigation.navigate('RouteOverview', {route: item})}>
          <Text style={styles.startButtonText}>{t('view_route')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, {paddingTop: insets.top}]}>
      {!isOnline && <OfflineBanner queueCount={queueCount} />}

      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t('my_routes')}</Text>
        <TouchableOpacity
          onPress={handleLogout}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
          accessibilityRole="button"
          accessibilityLabel={t('logout')}>
          <Text style={styles.logoutText}>{t('logout')}</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color={colors.primary} />
      ) : (
        <FlatList
          data={routes}
          keyExtractor={item => item._id}
          renderItem={renderRoute}
          scrollEnabled={scrollEnabled}
          // Each card can host a Leaflet WebView — keep the render window
          // small so low-end devices don't hold too many alive at once.
          initialNumToRender={4}
          windowSize={7}
          contentContainerStyle={[
            routes.length === 0 ? styles.emptyContainer : styles.list,
            {paddingBottom: insets.bottom + 16},
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{t('no_planned_routes')}</Text>
              <Text style={styles.emptySubtitle}>
                {isOnline ? t('no_routes_online') : t('no_routes_offline')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    container: {flex: 1, backgroundColor: colors.background},
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerTitle: {fontSize: type.h1, fontWeight: '700', color: colors.text},
    logoutText: {fontSize: type.label, color: colors.danger, fontWeight: '600'},
    loader: {marginTop: 40},
    list: {padding: 16, gap: 12},
    emptyContainer: {flexGrow: 1, justifyContent: 'center', padding: 16},
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: 16,
      shadowColor: '#000',
      shadowOffset: {width: 0, height: 1},
      shadowOpacity: 0.06,
      shadowRadius: 4,
      elevation: 2,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    routeName: {fontSize: type.body, fontWeight: '700', color: colors.text, flex: 1},
    statusBadge: {
      borderRadius: radii.sm,
      paddingHorizontal: 8,
      paddingVertical: 3,
      marginLeft: 8,
    },
    status_planned: {backgroundColor: colors.infoTint},
    status_in_progress: {backgroundColor: colors.warningTint},
    status_completed: {backgroundColor: colors.successTint},
    statusText: {fontSize: type.small, fontWeight: '600', color: colors.textSecondary},
    cardMeta: {fontSize: type.meta, color: colors.textSecondary, marginBottom: 4},
    cardNotes: {fontSize: type.meta, color: colors.textMuted, fontStyle: 'italic', marginBottom: 8},
    miniMapContainer: {
      height: 150,
      borderRadius: radii.sm,
      overflow: 'hidden',
      marginTop: 10,
      marginBottom: 4,
    },
    miniMap: {flex: 1},
    startButton: {
      marginTop: 12,
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      paddingVertical: 13,
      minHeight: touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    startButtonText: {color: colors.onPrimary, fontWeight: '700', fontSize: type.label},
    empty: {alignItems: 'center'},
    emptyTitle: {fontSize: type.h2, fontWeight: '700', color: colors.text, marginBottom: 8},
    emptySubtitle: {fontSize: type.meta, color: colors.textSecondary, textAlign: 'center'},
  });
