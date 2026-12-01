import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Bookmark, MessageCircle, Newspaper, PenSquare } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Logo } from '@/components/brand/Logo';
import { Button, Card, CardSkeleton, EmptyState, ErrorState, IconButton, Text } from '@/components/ui';
import type { FeedPost } from '@/features/social/api';
import { FollowButton } from '@/features/social/components/FollowButton';
import { PostCard } from '@/features/social/components/PostCard';
import { UserRow } from '@/features/social/components/UserRow';
import { useHomeFeed, useSuggestions } from '@/features/social/hooks';
import { useUnreadConversationsCount } from '@/features/messages/hooks';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const feed = useHomeFeed();
  const posts = useMemo<FeedPost[]>(() => feed.data?.pages.flat() ?? [], [feed.data]);
  const showSuggestions = !feed.isLoading && posts.length < 3;
  const suggestions = useSuggestions(5);
  const unreadMessages = useUnreadConversationsCount();

  const header = (
    <View style={styles.header}>
      <Logo size={28} />
      <View style={styles.headerActions}>
        <IconButton icon={Bookmark} accessibilityLabel={t('feed.saved')} onPress={() => router.push('/saved')} />
        <View>
          <IconButton icon={MessageCircle} accessibilityLabel={t('messages.title')} onPress={() => router.push('/messages')} />
          {unreadMessages > 0 ? (
            <View style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.background }]} pointerEvents="none">
              <Text variant="caption" style={styles.badgeText}>
                {unreadMessages > 9 ? '9+' : unreadMessages}
              </Text>
            </View>
          ) : null}
        </View>
        <IconButton icon={PenSquare} accessibilityLabel={t('feed.newPost')} onPress={() => router.push('/post/new')} />
      </View>
    </View>
  );

  const suggestionsBlock =
    showSuggestions && (suggestions.data ?? []).length > 0 ? (
      <Card padded={false} style={styles.suggestions}>
        <Text variant="title3" style={styles.suggestionsTitle}>
          {t('feed.suggestions')}
        </Text>
        {(suggestions.data ?? []).map((profile) => (
          <UserRow
            key={profile.id}
            user={profile}
            subtitle={t('explore.followers', { count: profile.followers_count })}
            right={<FollowButton targetId={profile.id} name={profile.display_name} state="none" />}
          />
        ))}
      </Card>
    ) : null;

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
      {header}
      {feed.isLoading ? (
        <View style={styles.list}>
          <CardSkeleton />
          <CardSkeleton />
        </View>
      ) : feed.error && posts.length === 0 ? (
        <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
      ) : (
        <FlashList
          data={posts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PostCard post={item} />}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          onEndReached={() => {
            if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          refreshControl={<RefreshControl refreshing={feed.isRefetching && !feed.isFetchingNextPage} onRefresh={() => void feed.refetch()} tintColor={colors.textSecondary} />}
          ListHeaderComponent={suggestionsBlock}
          ListEmptyComponent={
            <EmptyState icon={Newspaper} title={t('feed.empty')} message={t('feed.emptyBody')} actionLabel={t('explore.people')} onAction={() => router.push('/explore')} />
          }
          ListFooterComponent={
            posts.length > 0 && !feed.hasNextPage ? (
              <Text variant="footnote" color="textTertiary" align="center" style={styles.footer}>
                {t('feed.upToDate')}
              </Text>
            ) : feed.isFetchingNextPage ? (
              <CardSkeleton />
            ) : null
          }
        />
      )}
      {!feed.isLoading && posts.length === 0 ? null : (
        <View style={styles.fabWrap} pointerEvents="box-none">
          <Button title={t('feed.newPost')} icon={PenSquare} onPress={() => router.push('/post/new')} style={styles.fab} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', top: 2, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  badgeText: { color: '#FFFFFF', fontSize: 10, lineHeight: 12 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  headerActions: { flexDirection: 'row', gap: 4 },
  list: { paddingHorizontal: 12, paddingBottom: 96, paddingTop: 4 },
  separator: { height: 12 },
  suggestions: { marginBottom: 12, paddingVertical: 8 },
  suggestionsTitle: { paddingHorizontal: 16, paddingVertical: 6 },
  footer: { paddingVertical: 24 },
  fabWrap: { position: 'absolute', right: 16, bottom: 16 },
  fab: { borderRadius: 28, paddingHorizontal: 22 },
});
