/** Bulle d'un message vocal : lecture / pause, progression et durée. */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import type { Message } from '../api';
import { formatVoiceDuration } from '../format';
import { useVoiceUrl } from '../hooks';

export function VoiceBubble({ message, mine }: { message: Message; mine: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const url = useVoiceUrl(message.media_path);
  const player = useAudioPlayer(url.data ?? null);
  const status = useAudioPlayerStatus(player);
  const foreground = mine ? colors.onAccent : colors.text;

  // En fin de lecture, on revient au début (prêt à réécouter).
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      void player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  const duration = status.duration > 0 ? status.duration * 1000 : (message.duration_ms ?? 0);
  const elapsed = status.currentTime * 1000;
  const progress = duration > 0 ? Math.min(1, elapsed / duration) : 0;

  const toggle = () => {
    if (status.playing) {
      player.pause();
      return;
    }
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    player.play();
  };

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? t('messages.pauseVoice') : t('messages.playVoice')}
        onPress={toggle}
        disabled={!url.data}
        hitSlop={8}
        style={[styles.play, { backgroundColor: mine ? 'rgba(0,0,0,0.12)' : colors.surface }]}
      >
        {!url.data ? (
          <ActivityIndicator size="small" color={foreground} />
        ) : status.playing ? (
          <Pause size={18} color={foreground} fill={foreground} />
        ) : (
          <Play size={18} color={foreground} fill={foreground} />
        )}
      </Pressable>
      <View style={[styles.track, { backgroundColor: mine ? 'rgba(0,0,0,0.18)' : colors.border }]}>
        <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: foreground }]} />
      </View>
      <Text variant="caption" tabular style={{ color: foreground }}>
        {formatVoiceDuration(status.playing || elapsed > 0 ? elapsed : message.duration_ms)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 190 },
  play: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
});
