import React, {useState, useEffect, useCallback, useMemo, useRef} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useTranslation} from 'react-i18next';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';
import {useBarcodeScanner} from '@mgcrea/vision-camera-barcode-scanner';
import api from '../services/api';
import appConfig from '../config/appConfig';
import i18next, {SUPPORTED_LANGUAGES} from '../i18n';
import {setSecureItem, removeSecureItem} from '../services/secureStorage';
import {useTheme, type, radii, touchTarget} from '../theme';

// Allowed server hostnames for QR-based server configuration.
// Accepts the primary app domain or any *.coltivo.de subdomain.
function isAllowedServerHostname(hostname) {
  return hostname === 'app.coltivo.de' || hostname.endsWith('.coltivo.de');
}

function companyNameToSlug(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function LoginScreen({navigation}) {
  const {t, i18n} = useTranslation();
  const insets = useSafeAreaInsets();
  const {colors} = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [companyName, setCompanyName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [companyLocked, setCompanyLocked] = useState(false);
  const [loginCooldown, setLoginCooldown] = useState(0);
  const failedAttemptsRef = useRef(0);
  const cooldownTimerRef = useRef(null);
  const [langModalVisible, setLangModalVisible] = useState(false);
  const [configScanVisible, setConfigScanVisible] = useState(false);
  const [configScanned, setConfigScanned] = useState(false);

  const {hasPermission, requestPermission} = useCameraPermission();
  const device = useCameraDevice('back');

  const {props: cameraScanProps} = useBarcodeScanner({
    fps: 5,
    barcodeTypes: ['qr'],
    onBarcodeScanned: useCallback(
      async barcodes => {
        if (configScanned) return;
        const raw = barcodes[0]?.value;
        if (!raw) return;
        try {
          const cfg = JSON.parse(raw);
          if (cfg.type !== 'coltivo_config' || !cfg.companyName || !cfg.serverUrl) return;

          // Validate server URL: must be a valid HTTPS URL
          const trimmedUrl = cfg.serverUrl.trim();
          let parsedUrl;
          try {
            parsedUrl = new URL(trimmedUrl);
          } catch {
            Alert.alert(t('error'), t('invalid_server_url') || 'Invalid server URL');
            return;
          }
          if (parsedUrl.protocol !== 'https:') {
            Alert.alert(t('error'), t('https_required') || 'Server URL must use HTTPS');
            return;
          }
          if (!isAllowedServerHostname(parsedUrl.hostname)) {
            Alert.alert(t('error'), t('untrusted_server') || 'Server URL is not a trusted Coltivo server');
            return;
          }

          setConfigScanned(true);
          await AsyncStorage.setItem('saved_company_name', cfg.companyName.trim());
          await AsyncStorage.setItem('server_url', trimmedUrl);
          setCompanyName(cfg.companyName.trim());
          setCompanyLocked(true);
          setConfigScanVisible(false);
          setConfigScanned(false);
          Alert.alert(t('config_applied'), cfg.companyName.trim());
        } catch (_) {
          // not a config QR — ignore and keep scanning
        }
      },
      [configScanned, t],
    ),
  });

  async function openConfigScanner() {
    if (!hasPermission) {
      const granted = await requestPermission();
      if (!granted) {
        Alert.alert(t('permission_required'), t('camera_permission'));
        return;
      }
    }
    setConfigScanned(false);
    setConfigScanVisible(true);
  }

  // Clean up cooldown timer on unmount
  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
      }
    };
  }, []);

  // On mount: restore saved company name, falling back to the build-time default
  useEffect(() => {
    AsyncStorage.getItem('saved_company_name').then(saved => {
      if (saved) {
        setCompanyName(saved);
        setCompanyLocked(true);
      } else if (appConfig.DEFAULT_COMPANY_NAME) {
        setCompanyName(appConfig.DEFAULT_COMPANY_NAME);
        setCompanyLocked(true);
      }
    });
  }, []);

  async function changeLang(code) {
    await i18next.changeLanguage(code);
    await AsyncStorage.setItem('app_language', code);
    setLangModalVisible(false);
  }

  function startCooldown(seconds) {
    setLoginCooldown(seconds);
    cooldownTimerRef.current = setInterval(() => {
      setLoginCooldown(prev => {
        if (prev <= 1) {
          clearInterval(cooldownTimerRef.current);
          cooldownTimerRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  async function handleLogin() {
    if (loginCooldown > 0) {
      return;
    }

    if (!companyName.trim() || !username.trim() || !password) {
      Alert.alert(t('error'), t('fields_required'));
      return;
    }

    if (username.trim().length > 100 || password.length > 500 || companyName.trim().length > 100) {
      Alert.alert(t('error'), t('fields_required'));
      return;
    }

    const organizationSlug = companyNameToSlug(companyName);

    setLoading(true);
    try {
      // Use server URL from QR config if available, otherwise fall back to build-time default
      const storedUrl = await AsyncStorage.getItem('server_url');
      if (!storedUrl) {
        await AsyncStorage.setItem('server_url', appConfig.SERVER_URL);
      }

      const response = await api.post('/users/login', {
        username: username.trim(),
        password,
        organizationSlug,
      });

      const {token, user} = response.data;

      if (user.role !== 'driver' && user.role !== 'admin' && user.role !== 'manager') {
        Alert.alert(t('access_denied'), t('drivers_only'));
        if (!companyLocked) await AsyncStorage.removeItem('server_url');
        return;
      }

      await setSecureItem('auth_token', token);
      await setSecureItem('auth_user', JSON.stringify(user));
      await AsyncStorage.setItem('saved_company_name', companyName.trim());

      failedAttemptsRef.current = 0;
      navigation.replace('RouteList');
    } catch (err) {
      const status = err?.response?.status;
      let message;
      if (status === 401 || status === 403) {
        message = t('invalid_credentials') || t('login_failed_msg');
      } else if (status === 404) {
        message = t('company_not_found') || t('login_failed_msg');
      } else {
        message = t('login_failed_msg');
      }
      Alert.alert(t('login_failed'), message);
      if (!companyLocked) await AsyncStorage.removeItem('server_url');

      // Exponential backoff: 2^attempts seconds, capped at 32s (5 failures max)
      failedAttemptsRef.current += 1;
      const delay = Math.min(Math.pow(2, failedAttemptsRef.current), 32);
      startCooldown(delay);
    } finally {
      setLoading(false);
    }
  }

  const currentLang = SUPPORTED_LANGUAGES.find(l => l.code === i18n.language);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24},
        ]}
        keyboardShouldPersistTaps="handled">

        {/* Language picker button */}
        <TouchableOpacity
          style={styles.langButton}
          accessibilityRole="button"
          accessibilityLabel={t('select_language')}
          onPress={() => setLangModalVisible(true)}>
          <Text style={styles.langButtonText}>
            {currentLang?.flag ?? '🌐'} {(currentLang?.code ?? 'en').toUpperCase()}
          </Text>
        </TouchableOpacity>

        <Text style={styles.title}>{t('app_title')}</Text>
        <Text style={styles.subtitle}>{t('app_subtitle')}</Text>

        {/* Scan Setup QR button */}
        {!companyLocked && (
          <TouchableOpacity
            style={styles.scanConfigButton}
            onPress={openConfigScanner}>
            <Text style={styles.scanConfigText}>
              {t('scan_setup_qr')}
            </Text>
          </TouchableOpacity>
        )}

        <View style={styles.form}>
          <View style={styles.labelRow}>
            <Text style={styles.labelInRow}>{t('company')}</Text>
            {companyLocked && (
              <TouchableOpacity
                hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
                onPress={() => {
                  setCompanyLocked(false);
                  setCompanyName('');
                  AsyncStorage.removeItem('saved_company_name');
                }}>
                <Text style={styles.changeLink}>{t('change')}</Text>
              </TouchableOpacity>
            )}
          </View>
          <TextInput
            testID="login-company"
            style={[styles.input, companyLocked && styles.inputLocked]}
            placeholder={t('company_placeholder')}
            placeholderTextColor={colors.textMuted}
            value={companyName}
            onChangeText={setCompanyName}
            autoCapitalize="words"
            autoCorrect={false}
            editable={!companyLocked}
          />

          <Text style={styles.label}>{t('username')}</Text>
          <TextInput
            testID="login-username"
            style={styles.input}
            placeholder={t('username_placeholder')}
            placeholderTextColor={colors.textMuted}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
          />

          <View style={styles.labelRow}>
            <Text style={styles.labelInRow}>{t('password')}</Text>
            <TouchableOpacity
              hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
              accessibilityRole="button"
              onPress={() => setShowPassword(v => !v)}>
              <Text style={styles.changeLink}>
                {showPassword ? t('hide_password') : t('show_password')}
              </Text>
            </TouchableOpacity>
          </View>
          <TextInput
            testID="login-password"
            style={styles.input}
            placeholder={t('password')}
            placeholderTextColor={colors.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoComplete="password"
            textContentType="password"
          />

          <TouchableOpacity
            testID="login-submit"
            style={[styles.button, (loading || loginCooldown > 0) && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading || loginCooldown > 0}>
            {loading ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : loginCooldown > 0 ? (
              <Text style={styles.buttonText}>{t('login')} ({loginCooldown}s)</Text>
            ) : (
              <Text style={styles.buttonText}>{t('login')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Config QR scanner modal */}
      <Modal
        visible={configScanVisible}
        animationType="slide"
        onRequestClose={() => setConfigScanVisible(false)}>
        <View style={styles.scannerFlex}>
          {device ? (
            <Camera
              style={StyleSheet.absoluteFill}
              device={device}
              isActive={configScanVisible}
              {...cameraScanProps}
            />
          ) : null}
          <View style={[styles.scanOverlay, {paddingBottom: insets.bottom + 24}]}>
            <Text style={styles.scanTitle}>{t('scan_setup_qr')}</Text>
            <Text style={styles.scanHint}>{t('scan_config_hint')}</Text>
            <TouchableOpacity
              style={styles.scanCloseButton}
              onPress={() => setConfigScanVisible(false)}>
              <Text style={styles.scanCloseText}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Language selection modal */}
      <Modal
        visible={langModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLangModalVisible(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setLangModalVisible(false)}>
          <View style={styles.langCard}>
            <Text style={styles.langTitle}>{t('select_language')}</Text>
            {SUPPORTED_LANGUAGES.map(lang => (
              <TouchableOpacity
                key={lang.code}
                style={[
                  styles.langOption,
                  i18n.language === lang.code && styles.langOptionActive,
                ]}
                onPress={() => changeLang(lang.code)}>
                <Text style={styles.langOptionText}>
                  {lang.flag}{'  '}{lang.name}
                </Text>
                {i18n.language === lang.code && (
                  <Text style={styles.langCheck}>✓</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    flex: {flex: 1, backgroundColor: colors.background},
    scannerFlex: {flex: 1, backgroundColor: '#000'},
    container: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: 24,
    },
    langButton: {
      alignSelf: 'flex-end',
      backgroundColor: colors.surface,
      borderRadius: radii.pill,
      paddingHorizontal: 16,
      paddingVertical: 10,
      marginBottom: 16,
      shadowColor: '#000',
      shadowOffset: {width: 0, height: 1},
      shadowOpacity: 0.08,
      shadowRadius: 4,
      elevation: 2,
    },
    langButtonText: {
      fontSize: type.label,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    title: {
      fontSize: type.title,
      fontWeight: '800',
      color: colors.primary,
      textAlign: 'center',
      marginBottom: 4,
    },
    subtitle: {
      fontSize: type.meta,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: 40,
    },
    form: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: 24,
      shadowColor: '#000',
      shadowOffset: {width: 0, height: 2},
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 3,
    },
    labelRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 16,
      marginBottom: 6,
    },
    label: {
      fontSize: type.label,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 6,
      marginTop: 16,
    },
    labelInRow: {
      fontSize: type.label,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    changeLink: {
      fontSize: type.small,
      color: colors.primary,
      fontWeight: '700',
    },
    inputLocked: {
      backgroundColor: colors.primaryTint,
      color: colors.textSecondary,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: radii.sm,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: type.body,
      color: colors.text,
      backgroundColor: colors.inputBg,
      minHeight: touchTarget,
    },
    button: {
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      paddingVertical: 16,
      minHeight: touchTarget + 4,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 28,
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    buttonText: {
      color: colors.onPrimary,
      fontWeight: '700',
      fontSize: type.body,
    },
    // Scan Setup QR
    scanConfigButton: {
      backgroundColor: colors.primaryTint,
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: radii.md,
      paddingVertical: 14,
      minHeight: touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    scanConfigText: {
      fontSize: type.label,
      fontWeight: '700',
      color: colors.primary,
    },
    scanOverlay: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: 'rgba(0,0,0,0.6)',
      padding: 24,
      alignItems: 'center',
    },
    scanTitle: {
      fontSize: type.h2,
      fontWeight: '700',
      color: '#fff',
      marginBottom: 8,
    },
    scanHint: {
      fontSize: type.meta,
      color: '#e5e7eb',
      marginBottom: 20,
      textAlign: 'center',
    },
    scanCloseButton: {
      backgroundColor: '#fff',
      borderRadius: radii.sm,
      paddingVertical: 14,
      paddingHorizontal: 32,
      minHeight: touchTarget,
      justifyContent: 'center',
    },
    scanCloseText: {
      fontSize: type.body,
      fontWeight: '600',
      color: '#374151',
    },

    // Language modal
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 32,
    },
    langCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.xl,
      padding: 20,
      width: '100%',
      shadowColor: '#000',
      shadowOffset: {width: 0, height: 4},
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 8,
    },
    langTitle: {
      fontSize: type.body,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 16,
      textAlign: 'center',
    },
    langOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 13,
      paddingHorizontal: 12,
      minHeight: touchTarget,
      borderRadius: radii.md,
      marginBottom: 4,
    },
    langOptionActive: {
      backgroundColor: colors.primaryTint,
    },
    langOptionText: {
      fontSize: type.body,
      color: colors.text,
      fontWeight: '500',
    },
    langCheck: {
      fontSize: type.body,
      color: colors.primary,
      fontWeight: '700',
    },
  });
