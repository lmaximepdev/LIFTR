/**
 * Enregistrement d'un message vocal (expo-audio) : AAC mono 64 kb/s (≈ 1 Mo
 * pour 2 minutes), permission micro demandée au moment d'enregistrer.
 */
import { useState } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';

const VOICE_PRESET: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64_000 };

export function useVoiceRecording(maxDurationMs: number) {
  const recorder = useAudioRecorder(VOICE_PRESET);
  const state = useAudioRecorderState(recorder, 200);
  // Vrai entre « micro » et « envoyer / annuler » (l'enregistrement peut s'arrêter seul à la durée max).
  const [active, setActive] = useState(false);

  /** Démarre l'enregistrement ; false si l'accès au micro est refusé. */
  const start = async (): Promise<boolean> => {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) return false;
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record({ forDuration: maxDurationMs / 1000 });
    setActive(true);
    return true;
  };

  const release = () => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);

  /** Termine et renvoie le fichier enregistré. */
  const finish = async (): Promise<{ uri: string; durationMs: number } | null> => {
    const durationMs = Math.min(state.durationMillis, maxDurationMs);
    if (state.isRecording) await recorder.stop();
    await release();
    setActive(false);
    return recorder.uri ? { uri: recorder.uri, durationMs } : null;
  };

  const cancel = async () => {
    if (state.isRecording) await recorder.stop().catch(() => undefined);
    await release();
    setActive(false);
  };

  return { active, isRecording: state.isRecording, durationMs: Math.min(state.durationMillis, maxDurationMs), start, finish, cancel };
}
