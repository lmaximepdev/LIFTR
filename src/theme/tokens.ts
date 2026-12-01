/**
 * Jetons de design LIFTR.
 * Identité : noir profond, anthracite, blanc, accent vert citron « Volt ».
 * Le mode sombre est le thème principal ; le mode clair conserve la même
 * identité avec des contrastes adaptés (l'accent texte devient vert olive).
 */
import { Platform } from 'react-native';

export const palette = {
  black: '#0B0C0E',
  ink900: '#101216',
  ink800: '#15171B',
  ink700: '#1C1F25',
  ink600: '#252932',
  ink500: '#323743',
  ink400: '#6B7380',
  ink300: '#A2A9B4',
  ink100: '#E6E9EE',
  white: '#F4F6F8',
  volt: '#C5F23A',
  voltPressed: '#AEDB22',
  voltDeep: '#4C7A00',
  gold: '#FFC83D',
  green: '#3DDC97',
  red: '#FF5C5C',
  amber: '#FFB347',
  blue: '#5AA9FF',
} as const;

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfacePressed: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;
  accent: string;
  accentPressed: string;
  accentMuted: string;
  /** Accent lisible pour du texte/icône sur l'arrière-plan. */
  accentText: string;
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
  dangerMuted: string;
  info: string;
  record: string;
  recordMuted: string;
  overlay: string;
  skeleton: string;
  tabBar: string;
  /** Série unique des graphiques (validée : bande de luminosité + contraste ≥ 3:1). */
  chartSeries: string;
  chartSeriesWash: string;
  chartGrid: string;
  /** Schéma musculaire : zones au repos, muscles secondaires et principal (3 niveaux contrastés). */
  bodySilhouette: string;
  muscleSecondary: string;
  musclePrimary: string;
}

export const darkColors: ThemeColors = {
  background: palette.black,
  surface: palette.ink800,
  surfaceElevated: palette.ink700,
  surfacePressed: palette.ink600,
  border: '#23272E',
  borderStrong: palette.ink500,
  text: palette.white,
  textSecondary: palette.ink300,
  textTertiary: palette.ink400,
  textInverse: palette.black,
  accent: palette.volt,
  accentPressed: palette.voltPressed,
  accentMuted: 'rgba(197, 242, 58, 0.14)',
  accentText: palette.volt,
  onAccent: palette.black,
  success: palette.green,
  warning: palette.amber,
  danger: palette.red,
  dangerMuted: 'rgba(255, 92, 92, 0.14)',
  info: palette.blue,
  record: palette.gold,
  recordMuted: 'rgba(255, 200, 61, 0.15)',
  overlay: 'rgba(0, 0, 0, 0.62)',
  skeleton: '#1E2127',
  tabBar: 'rgba(11, 12, 14, 0.96)',
  chartSeries: '#7FB012',
  chartSeriesWash: 'rgba(127, 176, 18, 0.10)',
  chartGrid: '#23272E',
  bodySilhouette: '#3B404A',
  muscleSecondary: '#6E8F1F',
  musclePrimary: '#C5F23A',
};

export const lightColors: ThemeColors = {
  background: '#F5F6F8',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfacePressed: '#ECEEF2',
  border: '#E3E6EB',
  borderStrong: '#CDD2DA',
  text: '#0D0F12',
  textSecondary: '#555D6B',
  textTertiary: '#868D99',
  textInverse: palette.white,
  accent: palette.volt,
  accentPressed: palette.voltPressed,
  accentMuted: 'rgba(76, 122, 0, 0.10)',
  accentText: palette.voltDeep,
  onAccent: palette.black,
  success: '#12A26A',
  warning: '#C77700',
  danger: '#D93636',
  dangerMuted: 'rgba(217, 54, 54, 0.10)',
  info: '#1F6FD1',
  record: '#B07A00',
  recordMuted: 'rgba(255, 200, 61, 0.22)',
  overlay: 'rgba(13, 15, 18, 0.45)',
  skeleton: '#E7EAEE',
  tabBar: 'rgba(255, 255, 255, 0.97)',
  chartSeries: '#4C7A00',
  chartSeriesWash: 'rgba(76, 122, 0, 0.10)',
  chartGrid: '#E3E6EB',
  bodySilhouette: '#C5CBD4',
  muscleSecondary: '#8DB14A',
  musclePrimary: '#4C7A00',
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/** Polices chargées dans le layout racine (expo-font + @expo-google-fonts). */
export const fonts = {
  display: 'SpaceGrotesk_700Bold',
  displayMedium: 'SpaceGrotesk_600SemiBold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const typography = {
  hero: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, letterSpacing: -1 },
  display: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  title1: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  title2: { fontFamily: fonts.displayMedium, fontSize: 21, lineHeight: 27, letterSpacing: -0.2 },
  title3: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 23 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 23 },
  bodySemibold: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 23 },
  callout: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  subhead: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  subheadMedium: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  footnote: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.8 },
  stat: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, letterSpacing: -0.3 },
  statLarge: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
} as const;

export type TypographyVariant = keyof typeof typography;

export const shadows = {
  card: Platform.select({
    ios: { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 3 },
    default: {},
  }),
} as const;

export const layout = {
  /** Largeur maximale du contenu sur tablette et web. */
  maxContentWidth: 640,
  tabBarHeight: 64,
  hitSlop: { top: 10, bottom: 10, left: 10, right: 10 },
} as const;

export type ColorSchemeName = 'dark' | 'light';
export type ThemePreference = 'system' | ColorSchemeName;

export interface Theme {
  scheme: ColorSchemeName;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
}

export const themes: Record<ColorSchemeName, Theme> = {
  dark: { scheme: 'dark', colors: darkColors, spacing, radius, typography },
  light: { scheme: 'light', colors: lightColors, spacing, radius, typography },
};
