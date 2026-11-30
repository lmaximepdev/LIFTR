import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Button, LoadingView, Screen, Text, TextField, toast } from '@/components/ui';
import { useAuth, useMyProfile } from '@/features/auth/AuthProvider';
import { useUsernameAvailability } from '@/features/auth/useUsernameAvailability';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { mediaService, prepareImage } from '@/services/media/media-service';
import { publicAvatarUrl } from '@/services/media/public-urls';
import { supabase } from '@/services/supabase/client';
import { useTheme } from '@/theme/ThemeProvider';

export default function EditProfileScreen() {
  const { user } = useAuth();
  const me = useMyProfile();
  if (!me.data || !user) return <LoadingView />;
  // Formulaire initialisé une seule fois : un rafraîchissement en arrière-plan
  // n'écrase pas la saisie (le profil reste à jour pour l'avatar et la bannière).
  return <ProfileEditor key={me.data.id} userId={user.id} profile={me.data} />;
}

type ProfileData = NonNullable<ReturnType<typeof useMyProfile>['data']>;

function ProfileEditor({ userId, profile }: { userId: string; profile: ProfileData }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null);
  const availability = useUsernameAvailability(username, profile.username);

  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.myProfile(userId) }), queryClient.invalidateQueries({ queryKey: ['profile'] })]);

  const changeImage = async (kind: 'avatar' | 'banner') => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: kind === 'avatar' ? [1, 1] : [3, 1], quality: 1 });
    if (result.canceled) return;
    const asset = result.assets[0];
    setUploading(kind);
    try {
      const prepared = await prepareImage({ uri: asset.uri, kind: 'image', mimeType: asset.mimeType ?? 'image/jpeg', width: asset.width, height: asset.height }, kind);
      const path = `${userId}/${kind}-${Date.now()}.jpg`;
      await mediaService.upload(prepared, kind, path);
      const previous = kind === 'avatar' ? profile.avatar_path : profile.banner_path;
      const patch = kind === 'avatar' ? { avatar_path: path } : { banner_path: path };
      const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
      if (error) throw error;
      if (previous) await mediaService.remove([{ provider: 'supabase', bucket: 'avatars', path: previous }]).catch(() => undefined);
      await refresh();
    } catch (error) {
      toast.error(t(errorKey(error), { max: 15 }));
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    if (!displayName.trim()) return toast.error(t('validation.displayNameLength'));
    if (availability === 'invalid') return toast.error(t('validation.usernameFormat'));
    if (availability === 'taken') return toast.error(t('errors.usernameTaken'));
    if (availability === 'checking') return toast.info(t('auth.usernameChecking'));
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ display_name: displayName.trim(), username: username.trim().toLowerCase(), bio: bio.trim() || null })
        .eq('id', userId);
      if (error) throw error;
      await refresh();
      toast.success(t('common.saved'));
      router.back();
    } catch (error) {
      toast.error(t(errorKey(error)));
    } finally {
      setSaving(false);
    }
  };

  const bannerUri = publicAvatarUrl(profile.banner_path);
  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('profile.editTitle') }} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('profile.changeBanner')}
        onPress={() => void changeImage('banner')}
        style={[styles.banner, { backgroundColor: colors.surfaceElevated, borderRadius: radius.lg }]}
      >
        {bannerUri ? <Image source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        <View style={[styles.bannerBadge, { backgroundColor: colors.overlay }]}>
          <Camera size={16} color="#FFFFFF" />
          <Text variant="caption" style={{ color: '#FFFFFF' }}>
            {uploading === 'banner' ? t('common.loading') : t('profile.changeBanner')}
          </Text>
        </View>
      </Pressable>
      <View style={styles.avatarRow}>
        <Avatar path={profile.avatar_path} name={profile.display_name} size={84} />
        <Button title={t('profile.changeAvatar')} icon={Camera} variant="secondary" size="sm" loading={uploading === 'avatar'} onPress={() => void changeImage('avatar')} />
      </View>
      <TextField label={t('auth.displayName')} value={displayName} onChangeText={setDisplayName} maxLength={50} />
      <TextField
        label={t('auth.username')}
        value={username}
        onChangeText={(v) => setUsername(v.toLowerCase().replace(/\s/g, ''))}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={30}
        error={availability === 'invalid' ? t('validation.usernameFormat') : availability === 'taken' ? t('errors.usernameTaken') : undefined}
        hint={availability === 'available' ? t('auth.usernameAvailable') : undefined}
      />
      <TextField label={t('profile.bio')} value={bio} onChangeText={setBio} placeholder={t('profile.bioPlaceholder')} multiline maxLength={300} />
      <Button title={t('common.save')} size="lg" fullWidth loading={saving} onPress={() => void save()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
  banner: { height: 120, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  bannerBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
});
