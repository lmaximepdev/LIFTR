/**
 * Retours utilisateur : toasts, feuilles d'actions (bottom sheet) et
 * confirmations. Fonctionne à l'identique sur iOS, Android et web.
 */
import type { LucideIcon } from 'lucide-react-native';
import { CircleAlert, CircleCheck, Info } from 'lucide-react-native';
import { create } from 'zustand';
import { type ReactNode, useEffect, useState } from 'react';
import { Alert, Animated, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';

import { Text } from './Text';

// ---------------------------------------------------------------- Toasts
type ToastType = 'success' | 'error' | 'info';
interface ToastState {
  message: string | null;
  type: ToastType;
  id: number;
  show: (message: string, type?: ToastType) => void;
  hide: () => void;
}

const useToastStore = create<ToastState>((set) => ({
  message: null,
  type: 'info',
  id: 0,
  show: (message, type = 'info') => set((s) => ({ message, type, id: s.id + 1 })),
  hide: () => set({ message: null }),
}));

export const toast = {
  success: (message: string) => useToastStore.getState().show(message, 'success'),
  error: (message: string) => useToastStore.getState().show(message, 'error'),
  info: (message: string) => useToastStore.getState().show(message, 'info'),
};

export function ToastHost() {
  const { message, type, id, hide } = useToastStore();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!message) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => hide());
    }, 3200);
    return () => clearTimeout(timer);
  }, [id, message, hide, opacity]);

  if (!message) return null;
  const Icon: LucideIcon = type === 'success' ? CircleCheck : type === 'error' ? CircleAlert : Info;
  const tint = type === 'success' ? colors.success : type === 'error' ? colors.danger : colors.info;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.toastWrap, { top: insets.top + 8, opacity }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Pressable
        onPress={hide}
        style={[styles.toast, { backgroundColor: colors.surfaceElevated, borderRadius: radius.md, borderColor: colors.border }]}
      >
        <Icon size={18} color={tint} />
        <Text variant="subheadMedium" style={styles.toastText}>
          {message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ---------------------------------------------------------------- Sheet
export function Sheet({ visible, onClose, children, title }: { visible: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetRoot}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel="Close" />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + 12 },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: colors.borderStrong }]} />
          {title ? (
            <Text variant="title3" style={styles.sheetTitle} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface SheetAction {
  label: string;
  icon?: LucideIcon;
  destructive?: boolean;
  onPress: () => void;
}

export function ActionSheet({ visible, onClose, title, actions }: { visible: boolean; onClose: () => void; title?: string; actions: SheetAction[] }) {
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {actions.map((action) => (
        <Pressable
          key={action.label}
          accessibilityRole="button"
          onPress={() => {
            onClose();
            setTimeout(action.onPress, Platform.OS === 'ios' ? 250 : 0);
          }}
          style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.surfacePressed }]}
        >
          {action.icon ? <action.icon size={20} color={action.destructive ? colors.danger : colors.text} /> : null}
          <Text variant="bodyMedium" color={action.destructive ? 'danger' : 'text'}>
            {action.label}
          </Text>
        </Pressable>
      ))}
    </Sheet>
  );
}

// ---------------------------------------------------------------- Confirm
export function confirm(options: {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
}): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(globalThis.confirm?.(`${options.title}${options.message ? `\n\n${options.message}` : ''}`) ?? false);
  }
  return new Promise((resolve) => {
    Alert.alert(options.title, options.message, [
      { text: options.cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      { text: options.confirmLabel, style: options.destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}

const styles = StyleSheet.create({
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 1000 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderWidth: StyleSheet.hairlineWidth, maxWidth: 560 },
  toastText: { flexShrink: 1 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheet: { paddingTop: 8, maxHeight: '88%' },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 8 },
  sheetTitle: { paddingHorizontal: 20, paddingVertical: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, minHeight: 54 },
});
