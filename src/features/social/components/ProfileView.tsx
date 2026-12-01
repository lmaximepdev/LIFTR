import { format } from 'date-fns';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Award, Ban, BadgeCheck, Dumbbell, Ellipsis, Flag, Lock, PenSquare, Scale, Settings, ShieldQuestion, Trophy } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { HorizontalBars } from '@/components/charts/HorizontalBars';
import { ActionSheet, Avatar, Button, Card, EmptyState, ErrorState, IconButton, LoadingView, Pill, SegmentedControl, StatTile, Text, confirm, toast, type SheetAction } from '@/components/ui';
import { CoachingActions } from '@/features/coaching/components/CoachingActions';
import { MessageButton } from '@/features/messages/components/MessageButton';
import { usePreferences } from '@/features/settings/preferences-store';
import { exerciseName } from '@/features/training/api';
import { formatDurationShort, formatVolume, formatWeight } from '@/features/training/calc';
import { useLanguage } from '@/features/training/hooks';
import { dateLocale } from '@/lib/dates';
import { errorKey } from '@/lib/errors';
import { publicAvatarUrl } from '@/services/media/public-urls';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';
import { useStartWorkout } from '@/features/training/start';

import { useBlockMutation, useProfile, useProfileStats, useUserPosts } from '../hooks';
import { FollowButton } from './FollowButton';
import { PostCard } from './PostCard';
import { ReportSheet } from './ReportSheet';
import { MyProgress } from '@/features/body/components/MyProgress';

export function ProfileView({ username, header }: { username: string; header?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const profileQuery = useProfile(username);
  const data = profileQuery.data;
  const canView = !!data?.permissions.can_view_content && !data?.relationship.blocked_by_me;
  const stats = useProfileStats(data?.profile.id, canView);
  const [tab, setTab] = useState<'posts' | 'workouts' | 'progress'>('posts');
  const startWorkout = useStartWorkout();
  const posts = useUserPosts(data?.profile.id, tab === 'workouts' ? 'workout' : undefined, canView);
  const blockMutation = useBlockMutation();
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const postList = useMemo(() => posts.data?.pages.flat() ?? [], [posts.data]);

  if (profileQuery.isLoading) return <LoadingView />;
  if (profileQuery.error || !data) return <ErrorState error={profileQuery.error} onRetry={() => void profileQuery.refetch()} />;

  const { profile, relationship, permissions, coach } = data;
  const isMe = relationship.is_me;
  const bannerUri = publicAvatarUrl(profile.banner_path);

  const toggleBlock = async (block: boolean) => {
    if (block) {
      const ok = await confirm({
        title: t('post.blockUser', { name: profile.display_name }),
        message: t('post.blockConfirm', { name: profile.display_name }),
        confirmLabel: t('publicProfile.block'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      });
      if (!ok) return;
    }
    blockMutation.mutate({ targetId: profile.id, block }, { onError: (e) => toast.error(t(errorKey(e))) });
  };

  const actions: SheetAction[] = [
    relationship.blocked_by_me
      ? { label: t('publicProfile.unblock'), icon: Ban, onPress: () => void toggleBlock(false) }
      : { label: t('publicProfile.block'), icon: Ban, destructive: true, onPress: () => void toggleBlock(true) },
    { label: t('publicProfile.report'), icon: Flag, onPress: () => setReporting(true) },
  ];

  return (
    <ScrollView
      refreshControl={
        <RefreshControl
          refreshing={profileQuery.isRefetching}
          onRefresh={() => {
            void profileQuery.refetch();
            void stats.refetch();
            void posts.refetch();
          }}
          tintColor={colors.textSecondary}
        />
      }
      contentContainerStyle={styles.scroll}
    >
      <View style={[styles.banner, { backgroundColor: colors.surfaceElevated }]}>
        {bannerUri ? (
          <Image source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <LinearGradient colors={[colors.accentMuted, colors.background]} style={StyleSheet.absoluteFill} />
        )}
        {header}
      </View>
      <View style={styles.container}>
        <View style={styles.identityRow}>
          <View style={[styles.avatarRing, { borderColor: colors.background }]}>
            <Avatar path={profile.avatar_path} name={profile.display_name} size={88} />
          </View>
          <View style={styles.identityActions}>
            {isMe ? (
              <>
                <Button title={t('profile.edit')} variant="secondary" size="sm" onPress={() => router.push('/profile/edit')} />
                <IconButton icon={Settings} variant="filled" accessibilityLabel={t('settings.title')} onPress={() => router.push('/settings')} />
              </>
            ) : relationship.blocked_by_me ? (
              <Button title={t('publicProfile.unblock')} variant="secondary" size="sm" onPress={() => void toggleBlock(false)} />
            ) : (
              <>
                <FollowButton targetId={profile.id} name={profile.display_name} state={relationship.following} followedBy={relationship.followed_by} />
                <MessageButton userId={profile.id} />
                <IconButton icon={Ellipsis} variant="filled" accessibilityLabel={t('common.more')} onPress={() => setMenu(true)} />
              </>
            )}
          </View>
        </View>

        <View style={styles.identity}>
          <View style={styles.nameRow}>
            <Text variant="title1" style={styles.shrink}>
              {profile.display_name}
            </Text>
            {profile.is_coach ? <Pill label={t('profile.coachBadge')} tone="accent" /> : null}
            {profile.is_private ? <Lock size={16} color={colors.textSecondary} /> : null}
          </View>
          <Text variant="subhead" color="textSecondary">
            @{profile.username}
            {relationship.followed_by && !isMe ? ` · ${t('follow.followsYou')}` : ''}
          </Text>
          {profile.bio ? <Text variant="body">{profile.bio}</Text> : null}
          <Text variant="footnote" color="textTertiary">
            {t('profile.joined', { date: format(new Date(profile.created_at), 'MMMM yyyy', { locale: dateLocale(i18n.language) }) })}
          </Text>
        </View>

        <View style={styles.counts}>
          <Count label={t('profile.workouts')} value={profile.workouts_count} />
          <Count label={t('profile.followers')} value={profile.followers_count} onPress={canView ? () => router.push(`/user/${profile.username}/connections?tab=followers`) : undefined} />
          <Count label={t('profile.following')} value={profile.following_count} onPress={canView ? () => router.push(`/user/${profile.username}/connections?tab=following`) : undefined} />
        </View>

        {!isMe && !relationship.blocked_by_me ? (
          <View style={styles.secondaryActions}>
            {permissions.can_compare ? (
              <Button title={t('publicProfile.compare')} icon={Scale} variant="outline" size="sm" onPress={() => router.push(`/compare/${profile.username}`)} />
            ) : null}
            <CoachingActions profileId={profile.id} displayName={profile.display_name} isCoach={profile.is_coach} coach={coach} coaching={data.coaching} links={data.coaching_links} />
          </View>
        ) : null}

        {relationship.blocked_by_me ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('publicProfile.blockedNotice')}
            </Text>
          </Card>
        ) : !canView ? (
          <Card style={styles.locked}>
            <Lock size={28} color={colors.textSecondary} />
            <Text variant="title3">{t('profile.private')}</Text>
            <Text variant="subhead" color="textSecondary" align="center">
              {t('profile.privateHint')}
            </Text>
          </Card>
        ) : (
          <>
            {coach ? (
              <Card style={styles.section}>
                <Text variant="title3">{coach.professional_name || profile.display_name}</Text>
                {coach.headline ? <Text variant="subhead" color="textSecondary">{coach.headline}</Text> : null}
                <View style={styles.wrap}>
                  {coach.specialties.map((s) => (
                    <Pill key={s} label={t(`coach.specialties.${s}`)} />
                  ))}
                </View>
                {coach.experience_years ? <Text variant="footnote">{t('coach.experienceYears', { count: coach.experience_years })}</Text> : null}
                <Text variant="footnote" color={coach.accepting_students ? 'success' : 'textTertiary'}>
                  {coach.accepting_students ? t('coach.acceptingShort') : t('coach.notAccepting')} · {t('coach.studentCount', { count: coach.student_count })}
                </Text>
                {coach.bio ? <Text variant="body">{coach.bio}</Text> : null}
                {coach.certifications.map((c) => (
                  <View key={c.id} style={styles.cert}>
                    {c.verification_status === 'verified' ? <BadgeCheck size={16} color={colors.success} /> : <ShieldQuestion size={16} color={colors.textTertiary} />}
                    <View style={styles.flex}>
                      <Text variant="subheadMedium">{[c.name, c.issuer, c.year].filter(Boolean).join(' · ')}</Text>
                      <Text variant="caption" color={c.verification_status === 'verified' ? 'success' : 'textTertiary'}>
                        {c.verification_status === 'verified' ? t('coach.verified') : t('coach.declared')}
                      </Text>
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}

            {stats.data?.last_30_days ? (
              <Card style={styles.section}>
                <Text variant="overline" color="textSecondary" uppercase>
                  {t('profile.last30')}
                </Text>
                <View style={styles.row}>
                  <StatTile label={t('profile.workouts')} value={String(stats.data.last_30_days.workouts)} />
                  <StatTile label={t('workout.volume')} value={formatVolume(stats.data.last_30_days.volume_kg, units, i18n.language)} />
                  <StatTile label={t('workout.duration')} value={formatDurationShort(stats.data.last_30_days.duration_seconds)} />
                </View>
                {(stats.data.muscles ?? []).length > 0 ? (
                  <>
                    <Text variant="subheadMedium" color="textSecondary">
                      {t('profile.musclesWorked')}
                    </Text>
                    <HorizontalBars data={(stats.data.muscles ?? []).slice(0, 8).map((m) => ({ key: m.muscle, label: t(`muscles.${m.muscle}`), value: m.sets }))} formatValue={(v) => String(v)} />
                  </>
                ) : null}
              </Card>
            ) : null}

            {(stats.data?.top_records ?? []).length > 0 ? (
              <Card style={styles.section}>
                <Text variant="overline" color="textSecondary" uppercase>
                  {t('profile.topRecords')}
                </Text>
                {(stats.data?.top_records ?? []).map((r) => (
                  <View key={r.exercise_id} style={styles.row}>
                    <Trophy size={16} color={colors.record} />
                    <Text variant="subhead" style={styles.flex} numberOfLines={1}>
                      {exerciseName({ name: r.exercise_name, translations: r.translations }, lang)}
                    </Text>
                    <Text variant="subheadMedium" tabular>
                      {formatWeight(r.value, units)}
                      {r.reps ? ` × ${r.reps}` : ''}
                    </Text>
                  </View>
                ))}
              </Card>
            ) : null}

            {(stats.data?.achievements ?? []).length > 0 ? (
              <Card style={styles.section}>
                <Text variant="overline" color="textSecondary" uppercase>
                  {t('profile.badges')}
                </Text>
                <View style={styles.wrap}>
                  {(stats.data?.achievements ?? []).map((a) => (
                    <View key={a.slug} style={[styles.badge, { backgroundColor: a.tier >= 3 ? colors.recordMuted : colors.accentMuted, borderRadius: radius.md }]}>
                      <Award size={16} color={a.tier >= 3 ? colors.record : colors.accentText} />
                      <Text variant="caption">{exerciseName({ name: a.name, translations: a.translations }, lang)}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            ) : null}

            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: 'posts', label: t('publicProfile.tabPosts') },
                { value: 'workouts', label: t('publicProfile.tabWorkouts') },
                // Retour n°25 : ma progression (bilans, stats, records), visible seulement par moi.
                ...(isMe ? [{ value: 'progress' as const, label: t('publicProfile.tabProgress') }] : []),
              ]}
            />
            {isMe && tab === 'progress' ? <MyProgress /> : null}
            {isMe && tab === 'posts' ? (
              // Retour de test n°1 : publier directement depuis son profil, même sans publication.
              <Button title={t('post.composerTitle')} icon={PenSquare} variant="tinted" fullWidth onPress={() => router.push('/post/new')} />
            ) : null}
            {tab !== 'progress' && posts.isLoading ? <LoadingView /> : null}
            {tab !== 'progress' && !posts.isLoading && postList.length === 0 ? (
              <EmptyState
                compact
                icon={tab === 'workouts' && isMe ? Dumbbell : undefined}
                title={tab === 'posts' ? t('publicProfile.noPosts') : t('publicProfile.noWorkouts')}
                actionLabel={tab === 'workouts' && isMe ? t('training.startEmpty') : undefined}
                onAction={tab === 'workouts' && isMe ? () => void startWorkout() : undefined}
              />
            ) : null}
            {tab !== 'progress' && postList.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
            {tab !== 'progress' && posts.hasNextPage ? <Button title={t('common.more')} variant="secondary" loading={posts.isFetchingNextPage} onPress={() => void posts.fetchNextPage()} /> : null}
          </>
        )}
      </View>
      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={actions} />
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetType="profile" targetId={profile.id} />
    </ScrollView>
  );
}

function Count({ label, value, onPress }: { label: string; value: number; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={`${value} ${label}`} onPress={onPress} disabled={!onPress} style={styles.count}>
      <Text variant="stat">{value}</Text>
      <Text variant="footnote" color="textSecondary">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 40 },
  banner: { height: 140, width: '100%' },
  container: { paddingHorizontal: 16, gap: 16, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  identityRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -44 },
  avatarRing: { borderWidth: 4, borderRadius: 52 },
  identityActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  identity: { gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
  counts: { flexDirection: 'row', gap: 12 },
  count: { flex: 1 },
  secondaryActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  locked: { alignItems: 'center', gap: 8, paddingVertical: 28 },
  section: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cert: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
});
