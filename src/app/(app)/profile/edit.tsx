import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { Camera } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Button, LoadingView, Screen, Text, TextField, toast } from '@/components/ui';
import { isUsernameAvailable } from '@/features/auth/api';
import { useAuth, useMyProfile } from '@/features/auth/AuthProvider';
import { USERNAME_REGEX } from '@/features/auth/schemas';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { mediaService, prepareImage } from '@/services/media/media-service';
import { publicAvatarUrl } from '@/services/media/public-urls';
import { supabase } from '@/services/supabase/client';
import { useTheme } from '@/theme/ThemeProvider';

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const { user } = useAuth();
  const me = useMyProfile();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [usernameOk, setUsernameOk] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null);
  const debounced = useDebouncedValue(username, 400);

  useEffect(() => {
    if (!me.data) return;
    setDisplayName(me.data.display_name);
    setUsername(me.data.username);
    setBio(me.data.bio ?? '');
  }, [me.data]);

  useEffect(() => {
    if (!me.data || debounced === me.data.username) return setUsernameOk(null);
    if (!USERNAME_REGEX.test(debounced)) return setUsernameOk(false);
    let cancelled = false;
    isUsernameAvailable(debounced).then((ok) => !cancelled && setUsernameOk(ok)).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [debounced, me.data]);

  if (!me.data || !user) return <LoadingView />;
  const profile = me.data;

  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.myProfile(user.id) }), queryClient.invalidateQueries({ queryKey: ['profile'] })]);

  const changeImage = async (kind: 'avatar' | 'banner') => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: kind === 'avatar' ? [1, 1] : [3, 1], quality: 1 });
    if (result.canceled) return;
    const asset = result.assets[0];
    setUploading(kind);
    try {
      const prepared = await prepareImage({ uri: asset.uri, kind: 'image', mimeType: asset.mimeType ?? 'image/jpeg', width: asset.width, height: asset.height }, kind);
      const path = `${user.id}/${kind}-${Date.now()}.jpg`;
      await mediaService.upload(prepared, kind, path);
      const previous = kind === 'avatar' ? profile.avatar_path : profile.banner_path;
      const patch = kind === 'avatar' ? { avatar_path: path } : { banner_path: path };
      const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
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
    if (username !== profile.username && usernameOk !== true) return toast.error(t('errors.usernameTaken'));
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ display_name: displayName.trim(), username: username.trim().toLowerCase(), bio: bio.trim() || null })
        .eq('id', user.id);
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
        error={usernameOk === false ? (USERNAME_REGEX.test(username) ? t('errors.usernameTaken') : t('validation.usernameFormat')) : undefined}
        hint={usernameOk === true ? t('auth.usernameAvailable') : undefined}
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
