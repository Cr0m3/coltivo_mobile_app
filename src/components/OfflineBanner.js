import React, {useMemo} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {useTranslation} from 'react-i18next';
import {useTheme, type, radii} from '../theme';

export default function OfflineBanner({queueCount = 0}) {
  const {t} = useTranslation();
  const {colors} = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.banner}>
      <Text style={styles.text}>{t('no_network')}</Text>
      {queueCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{t('queued_count', {count: queueCount})}</Text>
        </View>
      )}
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    banner: {
      backgroundColor: colors.dangerStrong,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      paddingHorizontal: 16,
      gap: 12,
    },
    text: {
      color: '#fff',
      fontWeight: '600',
      fontSize: type.label,
    },
    badge: {
      backgroundColor: '#fff',
      borderRadius: radii.lg,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    badgeText: {
      color: colors.dangerStrong,
      fontWeight: '700',
      fontSize: type.small,
    },
  });
