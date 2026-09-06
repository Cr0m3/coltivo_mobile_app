import React, {useState, useEffect, useRef, useCallback, useMemo} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  ScrollView,
  Platform,
  TextInput,
  Modal,
  Linking,
  PermissionsAndroid,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import {useTranslation} from 'react-i18next';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {getSecureItem} from '../services/secureStorage';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';
import {useBarcodeScanner} from '@mgcrea/vision-camera-barcode-scanner';
import Geolocation from 'react-native-geolocation-service';
import api from '../services/api';
import {addToQueue} from '../services/offline';
import {notify} from '../services/notify';
import OfflineBanner from '../components/OfflineBanner';
import {useTheme, type, radii, touchTarget} from '../theme';

const FILL_STEPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const OVERFILL_STEPS = [110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240, 250];

const progressKey = routeId => `route_progress_${routeId}`;

export default function ActiveRouteScreen({route: navRoute, navigation}) {
  const {t} = useTranslation();
  const insets = useSafeAreaInsets();
  const {colors} = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {route} = navRoute.params;
  const bins = route.bins ?? [];

  const [currentIndex, setCurrentIndex] = useState(0);
  const [fillPercentage, setFillPercentage] = useState(50);
  const [overfill, setOverfill] = useState(false);
  const [overfillPercentage, setOverfillPercentage] = useState(110);
  const [overfillReason, setOverfillReason] = useState('');
  const [notes, setNotes] = useState('');
  const [qrScanned, setQrScanned] = useState(false);
  const [qrManual, setQrManual] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [queueCount, setQueueCount] = useState(0);
  const [manualModalVisible, setManualModalVisible] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [manualReason, setManualReason] = useState('');

  // Set once the route is finished so the leave guard lets navigation through.
  const routeCompletedRef = useRef(false);

  const {hasPermission, requestPermission} = useCameraPermission();
  const device = useCameraDevice('back');

  const currentBin = bins[currentIndex];
  const binData = currentBin?.bin ?? currentBin;

  useEffect(() => {
    navigation.setOptions({title: t('active_route_title')});
  }, [t, navigation]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOnline(!!state.isConnected);
    });
    return unsubscribe;
  }, []);

  // Restore persisted progress: if the app was killed (or the route left)
  // mid-route, resume at the first uncollected bin instead of bin 1.
  useEffect(() => {
    if (!route._id) {
      return;
    }
    AsyncStorage.getItem(progressKey(route._id)).then(saved => {
      const idx = Number(saved);
      if (saved != null && Number.isInteger(idx) && idx > 0 && idx < bins.length) {
        setCurrentIndex(idx);
        notify(t('progress_restored', {current: idx + 1, total: bins.length}));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Confirm before leaving mid-route (back gesture / header back).
  // Programmatic resets (e.g. session expiry) and post-completion
  // navigation pass through untouched.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', e => {
      const actionType = e.data.action.type;
      if (
        routeCompletedRef.current ||
        (actionType !== 'GO_BACK' && actionType !== 'POP')
      ) {
        return;
      }
      e.preventDefault();
      Alert.alert(t('leave_route_title'), t('leave_route_msg'), [
        {text: t('cancel'), style: 'cancel'},
        {
          text: t('leave'),
          style: 'destructive',
          onPress: () => navigation.dispatch(e.data.action),
        },
      ]);
    });
    return unsubscribe;
  }, [navigation, t]);

  // QR barcode scanner hook — only active when scanning=true
  const {props: cameraProps} = useBarcodeScanner({
    fps: 5,
    barcodeTypes: ['qr'],
    onBarcodeScanned: useCallback(
      barcodes => {
        if (!scanning || !currentBin) {
          return;
        }
        const code = barcodes[0]?.value;
        if (!code) {
          return;
        }
        const expected = currentBin.bin?.qrCode ?? currentBin.qrCode;
        if (code === expected) {
          setQrScanned(true);
          setScanning(false);
          notify(t('bin_scanned_ok'));
        } else {
          Alert.alert(
            t('wrong_qr'),
            t('wrong_qr_msg', {scanned: code, expected}),
          );
        }
      },
      [scanning, currentBin, t],
    ),
  });

  async function openScanner() {
    if (!hasPermission) {
      const granted = await requestPermission();
      if (!granted) {
        Alert.alert(t('permission_required'), t('camera_permission'));
        return;
      }
    }
    setScanning(true);
  }

  // Returns true if we hold (or were just granted) fine-location permission.
  // On Android 6+ the permission must be requested at runtime — without this
  // getCurrentPosition always hits the error callback.
  async function ensureLocationPermission() {
    if (Platform.OS !== 'android') {
      return true;
    }
    try {
      const already = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      );
      if (already) {
        return true;
      }
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: t('location_permission_title'),
          message: t('location_permission'),
          buttonPositive: t('confirm'),
          buttonNegative: t('cancel'),
        },
      );
      return result === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  }

  // Resolves to {lat, lng} or null when no fix is available — never (0, 0),
  // so the backend doesn't receive bogus "Null Island" coordinates.
  async function getCurrentLocation() {
    const hasLocation = await ensureLocationPermission();
    if (!hasLocation) {
      return null;
    }
    return new Promise(resolve => {
      Geolocation.getCurrentPosition(
        pos => resolve({lat: pos.coords.latitude, lng: pos.coords.longitude}),
        () => resolve(null),
        {enableHighAccuracy: true, timeout: 8000, maximumAge: 10000},
      );
    });
  }

  function openNavigation() {
    const lat = Number(binData?.coordinates?.lat);
    const lng = Number(binData?.coordinates?.lng);

    if (!isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      Alert.alert(t('no_location'), t('no_gps'));
      return;
    }

    const url = Platform.select({
      ios: `maps://app?daddr=${encodeURIComponent(lat)},${encodeURIComponent(lng)}&dirflg=d`,
      android: `google.navigation:q=${encodeURIComponent(lat)},${encodeURIComponent(lng)}`,
    });
    const fallback = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(lat)},${encodeURIComponent(lng)}`;

    Linking.canOpenURL(url).then(supported => {
      Linking.openURL(supported ? url : fallback);
    });
  }

  async function handleSubmit() {
    if (!currentBin) {
      return;
    }
    if (overfill && !overfillReason.trim()) {
      Alert.alert(t('required'), t('describe_container'));
      return;
    }
    setSubmitting(true);

    const location = await getCurrentLocation();
    const userRaw = await getSecureItem('auth_user');
    let user = {};
    if (userRaw) {
      try { user = JSON.parse(userRaw); } catch { /* corrupted — send without driver id */ }
    }

    const overfillNote = overfill ? `[Overfill >100%] ${overfillReason.trim()}` : '';
    const combinedNotes = [notes, overfillNote].filter(Boolean).join('\n');

    const payload = {
      bin: currentBin.bin?._id ?? currentBin._id ?? currentBin.bin,
      route: route._id,
      driver: user._id,
      fillPercentage: overfill ? overfillPercentage : fillPercentage,
      notes: combinedNotes,
      qrCodeScanned: qrScanned,
      ...(location ? {location} : {}),
    };

    try {
      const netState = await NetInfo.fetch();
      if (netState.isConnected) {
        await api.post('/collections/add', payload);
        notify(t('collection_recorded'));
      } else {
        const count = await addToQueue(payload);
        setQueueCount(count);
        notify(t('queued_msg', {count}), true);
      }
      advanceToNext();
    } catch (err) {
      // Network error mid-request — queue it
      const count = await addToQueue(payload);
      setQueueCount(count);
      notify(t('server_error_msg', {count}), true);
      advanceToNext();
    } finally {
      setSubmitting(false);
    }
  }

  function handleManualSubmit() {
    const expected = binData?.qrCode;
    if (!expected) {
      Alert.alert(t('error'), t('no_qr_on_file') || 'No QR code on file for this bin');
      return;
    }
    if (!manualCode.trim()) {
      Alert.alert(t('required'), t('enter_bin_code'));
      return;
    }
    if (!manualReason.trim()) {
      Alert.alert(t('required'), t('enter_reason'));
      return;
    }
    if (manualCode.trim() !== expected) {
      Alert.alert(t('wrong_code'), t('wrong_code_msg', {expected}));
      return;
    }
    setQrScanned(true);
    setQrManual(true);
    setNotes(prev => {
      const reasonNote = `[Manual QR] Reason: ${manualReason.trim()}`;
      return prev ? `${prev}\n${reasonNote}` : reasonNote;
    });
    setManualModalVisible(false);
    setManualCode('');
    setManualReason('');
  }

  function advanceToNext() {
    setQrScanned(false);
    setQrManual(false);
    setFillPercentage(50);
    setOverfill(false);
    setOverfillPercentage(110);
    setOverfillReason('');
    setNotes('');
    setManualCode('');
    setManualReason('');
    const next = currentIndex + 1;
    if (next < bins.length) {
      if (route._id) {
        AsyncStorage.setItem(progressKey(route._id), String(next));
      }
      setCurrentIndex(next);
    } else {
      if (route._id) {
        AsyncStorage.removeItem(progressKey(route._id));
      }
      routeCompletedRef.current = true;
      Alert.alert(t('route_complete'), t('all_bins_collected'), [
        {text: t('done'), onPress: () => navigation.navigate('RouteList')},
      ]);
    }
  }

  function handleSkip() {
    Alert.alert(t('skip_bin'), t('skip_bin_msg'), [
      {text: t('cancel'), style: 'cancel'},
      {text: t('skip'), style: 'destructive', onPress: advanceToNext},
    ]);
  }

  if (scanning) {
    return (
      <View style={styles.cameraContainer}>
        {device ? (
          <Camera
            style={StyleSheet.absoluteFill}
            device={device}
            isActive={scanning}
            {...cameraProps}
          />
        ) : (
          <Text style={styles.cameraError}>{t('no_camera')}</Text>
        )}
        <TouchableOpacity
          style={[styles.cancelScan, {top: insets.top + 12}]}
          onPress={() => setScanning(false)}>
          <Text style={styles.cancelScanText}>{t('cancel')}</Text>
        </TouchableOpacity>
        <View style={[styles.scanOverlay, {bottom: insets.bottom + 48}]}>
          <Text style={styles.scanHint}>{t('scan_hint')}</Text>
        </View>
      </View>
    );
  }

  if (!currentBin) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyText}>{t('no_bins')}</Text>
        <TouchableOpacity style={styles.doneButton} onPress={() => navigation.navigate('RouteList')}>
          <Text style={styles.doneButtonText}>{t('back_routes')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const rawAddress = binData?.address ?? binData?.location?.address ?? t('unknown_address');
  const address =
    typeof rawAddress === 'object'
      ? [rawAddress.street, rawAddress.city, rawAddress.postalCode, rawAddress.country]
          .filter(Boolean)
          .join(', ')
      : rawAddress;
  const qrCode = binData.qrCode ?? '—';

  return (
    <View style={styles.container}>
      {!isOnline && <OfflineBanner queueCount={queueCount} />}

      <View style={styles.progressBar}>
        <View
          style={[
            styles.progressFill,
            {width: `${((currentIndex + 1) / bins.length) * 100}%`},
          ]}
        />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: 40 + insets.bottom},
        ]}>
        <Text style={styles.progressText}>
          {t('bin_progress', {current: currentIndex + 1, total: bins.length})}
        </Text>

        <TouchableOpacity
          style={styles.binCard}
          onPress={openNavigation}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={t('tap_navigate')}>
          <View style={styles.binCardRow}>
            <View style={styles.binCardText}>
              <Text style={styles.binAddress}>{address}</Text>
              <Text testID="bin-qr-value" style={styles.binQR}>QR: {qrCode}</Text>
            </View>
            <View style={styles.navIcon}>
              <Text style={styles.navIconText}>↗</Text>
            </View>
          </View>
          <Text style={styles.navHint}>{t('tap_navigate')}</Text>
        </TouchableOpacity>

        {/* QR Scan */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{t('qr_verification')}</Text>
          {qrScanned ? (
            <View style={[styles.qrSuccess, qrManual && styles.qrManualSuccess]}>
              <Text style={[styles.qrSuccessText, qrManual && styles.qrManualSuccessText]}>
                {qrManual ? t('code_manual') : t('bin_scanned')}
              </Text>
            </View>
          ) : (
            <>
              <TouchableOpacity style={styles.scanButton} onPress={openScanner}>
                <Text style={styles.scanButtonText}>{t('scan_qr')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="bin-manual-open"
                style={styles.manualButton}
                onPress={() => setManualModalVisible(true)}>
                <Text style={styles.manualButtonText}>{t('enter_manual')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Manual Code Modal */}
        <Modal
          visible={manualModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setManualModalVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, {paddingBottom: 24 + insets.bottom}]}>
              <Text style={styles.modalTitle}>{t('manual_entry_title')}</Text>
              <Text style={styles.modalLabel}>{t('bin_code_label')}</Text>
              <TextInput
                testID="bin-manual-input"
                style={styles.modalInput}
                placeholder={t('bin_code_placeholder')}
                placeholderTextColor={colors.textMuted}
                value={manualCode}
                onChangeText={setManualCode}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={100}
              />
              <Text style={styles.modalLabel}>{t('manual_reason_label')}</Text>
              <TextInput
                testID="bin-manual-reason"
                style={[styles.modalInput, styles.modalInputMultiline]}
                placeholder={t('manual_reason_placeholder')}
                placeholderTextColor={colors.textMuted}
                value={manualReason}
                onChangeText={setManualReason}
                multiline
                numberOfLines={3}
                maxLength={500}
              />
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.modalCancel}
                  onPress={() => {
                    setManualModalVisible(false);
                    setManualCode('');
                    setManualReason('');
                  }}>
                  <Text style={styles.modalCancelText}>{t('cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity testID="bin-manual-confirm" style={styles.modalConfirm} onPress={handleManualSubmit}>
                  <Text style={styles.modalConfirmText}>{t('confirm')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Fill Percentage Selector */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>
            {overfill
              ? t('fill_level_overfill', {level: overfillPercentage})
              : t('fill_level', {level: fillPercentage})}
          </Text>
          <View style={styles.fillBar}>
            <View
              style={[
                styles.fillFill,
                {
                  width: overfill ? `${Math.min((overfillPercentage / 250) * 100, 100)}%` : `${fillPercentage}%`,
                  backgroundColor: overfill ? colors.overfill : fillPercentage > 80 ? colors.danger : fillPercentage > 50 ? '#f39c12' : colors.success,
                },
              ]}
            />
          </View>
          {!overfill ? (
            <View style={styles.fillSteps}>
              {FILL_STEPS.map(step => (
                <TouchableOpacity
                  key={step}
                  testID={`fill-${step}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${step}%`}
                  style={[styles.fillStep, fillPercentage === step && styles.fillStepActive]}
                  onPress={() => setFillPercentage(step)}>
                  <Text
                    style={[
                      styles.fillStepText,
                      fillPercentage === step && styles.fillStepTextActive,
                    ]}>
                    {step}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <View style={styles.fillSteps}>
              {OVERFILL_STEPS.map(step => (
                <TouchableOpacity
                  key={step}
                  accessibilityRole="button"
                  accessibilityLabel={`${step}%`}
                  style={[styles.fillStep, styles.fillStepOverfill, overfillPercentage === step && styles.fillStepOverfillActive]}
                  onPress={() => setOverfillPercentage(step)}>
                  <Text
                    style={[
                      styles.fillStepText,
                      overfillPercentage === step && styles.fillStepOverfillTextActive,
                    ]}>
                    {step}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          <TouchableOpacity
            style={[styles.overfillToggle, overfill && styles.overfillToggleActive]}
            onPress={() => setOverfill(v => !v)}>
            <Text style={[styles.overfillToggleText, overfill && styles.overfillToggleTextActive]}>
              {overfill ? t('overfill_active') : t('overfill_toggle')}
            </Text>
          </TouchableOpacity>
          {overfill && (
            <>
              <Text style={styles.overfillLabel}>{t('overfill_label')}</Text>
              <TextInput
                style={[styles.modalInput, styles.modalInputMultiline, styles.overfillInput]}
                placeholder={t('overfill_placeholder')}
                placeholderTextColor={colors.textMuted}
                value={overfillReason}
                onChangeText={setOverfillReason}
                multiline
                numberOfLines={3}
                maxLength={500}
              />
            </>
          )}
        </View>

        {/* Action Buttons */}
        <View style={styles.actions}>
          <TouchableOpacity style={styles.skipButton} onPress={handleSkip} disabled={submitting}>
            <Text style={styles.skipButtonText}>{t('skip')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            testID="bin-submit"
            style={[styles.submitButton, submitting && styles.buttonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}>
            {submitting ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.submitButtonText}>
                {currentIndex + 1 === bins.length ? t('complete_route') : t('submit_next')}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    container: {flex: 1, backgroundColor: colors.background},
    centered: {flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24},
    scrollContent: {padding: 16},
    progressBar: {height: 4, backgroundColor: colors.border},
    progressFill: {height: 4, backgroundColor: colors.primary},
    progressText: {
      textAlign: 'center',
      color: colors.textSecondary,
      fontSize: type.meta,
      marginBottom: 16,
      marginTop: 8,
    },
    binCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: 16,
      marginBottom: 16,
      shadowColor: '#000',
      shadowOffset: {width: 0, height: 1},
      shadowOpacity: 0.06,
      shadowRadius: 4,
      elevation: 2,
    },
    binCardRow: {flexDirection: 'row', alignItems: 'center'},
    binCardText: {flex: 1},
    navIcon: {
      width: touchTarget,
      height: touchTarget,
      borderRadius: touchTarget / 2,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginLeft: 12,
    },
    navIconText: {color: colors.onPrimary, fontSize: 20, fontWeight: '700'},
    navHint: {fontSize: type.small, color: colors.primary, marginTop: 8, fontWeight: '500'},
    binAddress: {fontSize: type.body, fontWeight: '700', color: colors.text, marginBottom: 4},
    binQR: {fontSize: type.label, color: colors.textMuted, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace'},
    section: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: 16,
      marginBottom: 12,
      shadowColor: '#000',
      shadowOffset: {width: 0, height: 1},
      shadowOpacity: 0.06,
      shadowRadius: 4,
      elevation: 2,
    },
    sectionLabel: {fontSize: type.label, fontWeight: '600', color: colors.textSecondary, marginBottom: 12},
    qrSuccess: {
      backgroundColor: colors.successTint,
      borderRadius: radii.sm,
      padding: 14,
      alignItems: 'center',
    },
    qrSuccessText: {color: colors.successText, fontWeight: '700', fontSize: type.body},
    scanButton: {
      backgroundColor: colors.primary,
      borderRadius: radii.sm,
      paddingVertical: 14,
      minHeight: touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scanButtonText: {color: colors.onPrimary, fontWeight: '700', fontSize: type.body},
    manualButton: {
      marginTop: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: radii.sm,
      paddingVertical: 13,
      minHeight: touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    manualButtonText: {color: colors.primary, fontWeight: '600', fontSize: type.label},
    qrManualSuccess: {backgroundColor: colors.warningTint},
    qrManualSuccessText: {color: colors.warningText},
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      justifyContent: 'flex-end',
    },
    modalCard: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 24,
    },
    modalTitle: {fontSize: type.h2, fontWeight: '700', color: colors.text, marginBottom: 20},
    modalLabel: {fontSize: type.label, fontWeight: '600', color: colors.textSecondary, marginBottom: 6, marginTop: 12},
    modalInput: {
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: radii.sm,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: type.body,
      color: colors.text,
      backgroundColor: colors.inputBg,
      minHeight: touchTarget,
    },
    modalInputMultiline: {height: 88, textAlignVertical: 'top'},
    modalActions: {flexDirection: 'row', gap: 12, marginTop: 24},
    modalCancel: {
      flex: 1,
      borderWidth: 1.5,
      borderColor: colors.inputBorder,
      borderRadius: radii.md,
      paddingVertical: 13,
      minHeight: touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalCancelText: {color: colors.textSecondary, fontWeight: '600', fontSize: type.body},
    modalConfirm: {
      flex: 2,
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      paddingVertical: 13,
      minHeight: touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalConfirmText: {color: colors.onPrimary, fontWeight: '700', fontSize: type.body},
    fillBar: {
      height: 12,
      backgroundColor: colors.border,
      borderRadius: 6,
      overflow: 'hidden',
      marginBottom: 12,
    },
    fillFill: {height: '100%', borderRadius: 6},
    fillSteps: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12},
    overfillToggle: {
      marginTop: 12,
      borderWidth: 1.5,
      borderColor: colors.overfill,
      borderRadius: radii.sm,
      paddingVertical: 12,
      minHeight: touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fillStepOverfill: {borderColor: colors.overfill},
    fillStepOverfillActive: {borderColor: colors.overfill, backgroundColor: colors.overfill},
    fillStepOverfillTextActive: {color: colors.onPrimary, fontWeight: '700'},
    overfillToggleActive: {backgroundColor: colors.overfill},
    overfillToggleText: {color: colors.overfill, fontWeight: '600', fontSize: type.label},
    overfillToggleTextActive: {color: colors.onPrimary},
    overfillLabel: {fontSize: type.label, fontWeight: '600', color: colors.overfill, marginTop: 14, marginBottom: 6},
    overfillInput: {marginTop: 0},
    fillStep: {
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: radii.sm,
      minWidth: touchTarget,
      minHeight: touchTarget,
      paddingHorizontal: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.inputBg,
    },
    fillStepActive: {borderColor: colors.primary, backgroundColor: colors.primary},
    fillStepText: {fontSize: type.body, color: colors.text},
    fillStepTextActive: {color: colors.onPrimary, fontWeight: '700'},
    actions: {flexDirection: 'row', gap: 12, marginTop: 8},
    skipButton: {
      flex: 1,
      borderWidth: 1.5,
      borderColor: colors.inputBorder,
      borderRadius: radii.md,
      paddingVertical: 16,
      minHeight: touchTarget + 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    skipButtonText: {color: colors.textSecondary, fontWeight: '600', fontSize: type.body},
    submitButton: {
      flex: 2,
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      paddingVertical: 16,
      minHeight: touchTarget + 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonDisabled: {opacity: 0.6},
    submitButtonText: {color: colors.onPrimary, fontWeight: '700', fontSize: type.body},
    cameraContainer: {flex: 1, backgroundColor: '#000'},
    cameraError: {color: '#fff', textAlign: 'center', marginTop: 80},
    cancelScan: {
      position: 'absolute',
      right: 20,
      backgroundColor: 'rgba(0,0,0,0.6)',
      borderRadius: radii.pill,
      paddingHorizontal: 20,
      paddingVertical: 12,
      minHeight: touchTarget,
      justifyContent: 'center',
    },
    cancelScanText: {color: '#fff', fontWeight: '600', fontSize: type.body},
    scanOverlay: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
    },
    scanHint: {
      color: '#fff',
      fontSize: type.meta,
      backgroundColor: 'rgba(0,0,0,0.55)',
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: radii.sm,
    },
    emptyText: {fontSize: type.body, color: colors.textSecondary, marginBottom: 20},
    doneButton: {
      backgroundColor: colors.primary,
      borderRadius: radii.sm,
      paddingHorizontal: 24,
      paddingVertical: 14,
      minHeight: touchTarget,
      justifyContent: 'center',
    },
    doneButtonText: {color: colors.onPrimary, fontWeight: '700', fontSize: type.body},
  });
