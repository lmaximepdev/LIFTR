import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { MessageCircle, Timer, TrendingUp } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LogoMark } from '@/components/brand/Logo';
import { Button, Text } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';

export default function WelcomeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const pitches = [
    { icon: Timer, text: t('brand.pitch1') },
    { icon: TrendingUp, text: t('brand.pitch2') },
    { icon: MessageCircle, text: t('brand.pitch3') },
  ];
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={[colors.accentMuted, 'transparent']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.6, y: 0.55 }}
      />
      <SafeAreaView style={styles.safe}>
        <View style={styles.hero}>
          <View style={[styles.markTile, { backgroundColor: '#0B0C0E', borderColor: colors.border }]}>
            <LogoMark size={64} />
          </View>
          <Text variant="hero" style={styles.wordmark}>
            LIFTR
          </Text>
          <Text variant="title3" color="textSecondary" style={styles.tagline}>
            {t('brand.tagline')}
          </Text>
          <View style={styles.pitches}>
            {pitches.map(({ icon: Icon, text }) => (
              <View key={text} style={styles.pitch}>
                <View style={[styles.pitchIcon, { backgroundColor: colors.accentMuted }]}>
                  <Icon size={18} color={colors.accentText} />
                </View>
                <Text variant="callout" style={styles.pitchText}>
                  {text}
                </Text>
              </View>
            ))}
          </View>
        </View>
        <View style={styles.actions}>
          <Button title={t('auth.signUp')} size="lg" fullWidth onPress={() => router.push('/sign-up')} />
          <Button title={t('auth.signIn')} size="lg" variant="secondary" fullWidth onPress={() => router.push('/sign-in')} />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1, paddingHorizontal: 24, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  hero: { flex: 1, justifyContent: 'center' },
  markTile: { width: 88, height: 88, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  wordmark: { marginTop: 24, fontSize: 56, lineHeight: 60, letterSpacing: -2 },
  tagline: { marginTop: 8 },
  pitches: { marginTop: 36, gap: 16 },
  pitch: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pitchIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pitchText: { flex: 1 },
  actions: { gap: 12, paddingBottom: 12 },
});
