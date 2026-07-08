import {useColorScheme} from 'react-native';

/**
 * Central design tokens for the Coltivo Driver app.
 *
 * Brand palette follows www.coltivo.de: Coltivo green as primary,
 * orange as accent. All screens build their styles from these tokens —
 * do not hardcode colors in screen StyleSheets.
 *
 * Both a light and a dark palette are provided; `useTheme()` resolves
 * the active one from the system color scheme (drivers on early shifts
 * get a dark UI automatically).
 */

const light = {
  primary: '#1e7e34',
  primaryPressed: '#166529',
  primaryTint: '#e7f3ea',
  accent: '#ff6b35',
  onPrimary: '#ffffff',

  background: '#f2f4f2',
  surface: '#ffffff',
  border: '#e5e7eb',

  text: '#1f2937',
  textSecondary: '#4b5563',
  textMuted: '#6b7280',

  inputBg: '#f9fafb',
  inputBorder: '#d1d5db',

  danger: '#dc2626',
  dangerStrong: '#b91c1c',
  warningTint: '#fef9c3',
  warningText: '#854d0e',
  success: '#16a34a',
  successTint: '#dcfce7',
  successText: '#166534',
  overfill: '#7c3aed',
  info: '#2563eb',
  infoTint: '#dbeafe',

  statusBarStyle: 'dark-content',
};

const dark = {
  primary: '#2ea84f',
  primaryPressed: '#27923f',
  primaryTint: '#173d24',
  accent: '#ff8a5c',
  onPrimary: '#ffffff',

  background: '#131614',
  surface: '#1d211e',
  border: '#323834',

  text: '#f3f4f6',
  textSecondary: '#c8cdc9',
  textMuted: '#959c97',

  inputBg: '#171b18',
  inputBorder: '#3d443f',

  danger: '#f87171',
  dangerStrong: '#b91c1c',
  warningTint: '#4a3a10',
  warningText: '#fde68a',
  success: '#4ade80',
  successTint: '#14391f',
  successText: '#bbf7d0',
  overfill: '#8b5cf6',
  info: '#60a5fa',
  infoTint: '#1e3a5f',

  statusBarStyle: 'light-content',
};

// Font sizes tuned for outdoor readability (drivers in daylight, gloves on).
export const type = {
  title: 32,
  h1: 20,
  h2: 18,
  body: 16,
  label: 14,
  meta: 14,
  small: 12,
};

export const radii = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 16,
  pill: 20,
};

// Material minimum touch target.
export const touchTarget = 48;

export function useTheme() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return {scheme, colors: scheme === 'dark' ? dark : light};
}
