import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Flag, Search, Trophy, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, CardSkeleton, Chip, ChipScroller, EmptyState, LoadingView, SegmentedControl, Text } from '@/components/ui';
import { fetchProfilesList, searchPosts, searchProfiles, type FeedPost, type PostType } from '@/features/social/api';
import { FollowButton } from '@/features/social/components/FollowButton';
import { PostCard } from '@/features/social/components/PostCard';
import { UserRow } from '@/features/social/components/UserRow';
import { useExplorePopular, useExploreRecent, useSuggestions } from '@/features/social/hooks';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';

type SearchTab = 'people' | 'coaches' | 'posts';
type ListKind = 'most_followed' | 'new_members' | 'coaches';
type PostsKind = 'recent' | 'popular' | 'records';

export default function ExploreScreen() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [query, setQuery] = useState('');
  const q = useDebouncedValue(query.trim(), 350);
  const [searchTab, setSearchTab] = useState<SearchTab>('people');
  const [listKind, setListKind] = useState<ListKind>('most_followed');
  const [postsKind, setPostsKind] = useState<PostsKind>('recent');

  const peopleSearch = useQuery({
    queryKey: ['search', searchTab, q],
    enabled: q.length >= 1 && searchTab !== 'posts',
    queryFn: () => searchProfiles(q, searchTab === 'coaches'),
  });
  const postSearch = useQuery({ queryKey: ['search', 'posts', q], enabled: q.length >= 2 && searchTab === 'posts', queryFn: () => searchPosts(q) });
  const suggestions = useSuggestions(5);
  const profilesList = useQuery({ queryKey: ['profiles-list', listKind], queryFn: () => fetchProfilesList(listKind) });
  const recordType: PostType | undefined = postsKind === 'records' ? 'personal_record' : undefined;
  const recent = useExploreRecent(recordType);
  const popular = useExplorePopular();
  const postsQuery = postsKind === 'popular' ? popular : recent;
  const posts = useMemo<FeedPost[]>(() => (postsQuery.data?.pages.flat() ?? []) as FeedPost[], [postsQuery.data]);

  const searchBar = (
    <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.md }]}>
      <Search size={18} color={colors.textTertiary} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('explore.searchPlaceholder')}
        placeholderTextColor={colors.textTertiary}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={t('common.search')}
        style={[styles.searchInput, { color: colors.text }]}
      />
      {query ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => setQuery('')}>
          <X size={18} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );

  if (q.length > 0) {
    const people = peopleSearch.data ?? [];
    return (
      <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
        <View style={styles.headerBlock}>
          {searchBar}
          <SegmentedControl
            value={searchTab}
            onChange={setSearchTab}
            options={[
              { value: 'people', label: t('explore.people') },
              { value: 'coaches', label: t('explore.coaches') },
              { value: 'posts', label: t('explore.posts') },
            ]}
          />
        </View>
        {searchTab === 'posts' ? (
          postSearch.isLoading ? (
            <LoadingView />
          ) : (
            <FlashList
              data={postSearch.data ?? []}
              keyExtractor={(p) => p.id}
              renderItem={({ item }) => <PostCard post={item} />}
              contentContainerStyle={styles.list}
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              ListEmptyComponent={<EmptyState compact title={t('explore.noResults')} />}
            />
          )
        ) : peopleSearch.isLoading ? (
          <LoadingView />
        ) : (
          <FlashList
            data={people}
            keyExtractor={(p) => p.id}
            renderItem={({ item }) => <UserRow user={item} />}
            ListEmptyComponent={<EmptyState compact title={t('explore.noResults')} />}
          />
        )}
      </SafeAreaView>
    );
  }

  const header = (
    <View style={styles.headerBlock}>
      <Text variant="title1" accessibilityRole="header">
        {t('tabs.explore')}
      </Text>
      {searchBar}
      <View style={styles.quickLinks}>
        <Card onPress={() => router.push('/leaderboard')} accessibilityLabel={t('explore.leaderboard')} style={styles.quick}>
          <Trophy size={20} color={colors.record} />
          <Text variant="subheadMedium">{t('explore.leaderboard')}</Text>
        </Card>
        <Card onPress={() => router.push('/challenges')} accessibilityLabel={t('explore.challenges')} style={styles.quick}>
          <Flag size={20} color={colors.accentText} />
          <Text variant="subheadMedium">{t('explore.challenges')}</Text>
        </Card>
      </View>

      {(suggestions.data ?? []).length > 0 ? (
        <Card padded={false} style={styles.cardList}>
          <Text variant="title3" style={styles.cardTitle}>
            {t('feed.suggestions')}
          </Text>
          {(suggestions.data ?? []).map((p) => (
            <UserRow key={p.id} user={p} subtitle={t('explore.followers', { count: p.followers_count })} right={<FollowButton targetId={p.id} name={p.display_name} state="none" />} />
          ))}
        </Card>
      ) : null}

      <ChipScroller>
        <Chip label={t('explore.mostFollowed')} selected={listKind === 'most_followed'} onPress={() => setListKind('most_followed')} />
        <Chip label={t('explore.newMembers')} selected={listKind === 'new_members'} onPress={() => setListKind('new_members')} />
        <Chip label={t('explore.availableCoaches')} selected={listKind === 'coaches'} onPress={() => setListKind('coaches')} />
      </ChipScroller>
      <Card padded={false} style={styles.cardList}>
        {profilesList.isLoading ? <LoadingView /> : null}
        {!profilesList.isLoading && (profilesList.data ?? []).length === 0 ? <EmptyState compact title={t('explore.noResults')} /> : null}
        {(profilesList.data ?? []).slice(0, 8).map((p) => (
          <UserRow key={p.id} user={p} subtitle={t('explore.followers', { count: p.followers_count })} />
        ))}
      </Card>

      <ChipScroller>
        <Chip label={t('explore.recent')} selected={postsKind === 'recent'} onPress={() => setPostsKind('recent')} />
        <Chip label={t('explore.popular')} selected={postsKind === 'popular'} onPress={() => setPostsKind('popular')} />
        <Chip label={t('explore.records')} selected={postsKind === 'records'} onPress={() => setPostsKind('records')} />
      </ChipScroller>
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <FlashList
        data={posts}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <PostCard post={item} />}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        onEndReached={() => postsQuery.hasNextPage && !postsQuery.isFetchingNextPage && void postsQuery.fetchNextPage()}
        refreshControl={
          <RefreshControl
            refreshing={postsQuery.isRefetching}
            onRefresh={() => {
              void postsQuery.refetch();
              void profilesList.refetch();
              void suggestions.refetch();
            }}
            tintColor={colors.textSecondary}
          />
        }
        ListEmptyComponent={postsQuery.isLoading ? <CardSkeleton /> : <EmptyState compact title={t('explore.noResults')} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: 14, paddingBottom: 12, paddingHorizontal: 4, paddingTop: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 46, borderWidth: StyleSheet.hairlineWidth },
  searchInput: { flex: 1, fontSize: 16, fontFamily: 'Inter_400Regular' },
  quickLinks: { flexDirection: 'row', gap: 12 },
  quick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardList: { paddingVertical: 6 },
  cardTitle: { paddingHorizontal: 16, paddingVertical: 6 },
  list: { paddingHorizontal: 12, paddingBottom: 32, maxWidth: layout.maxContentWidth },
  sep: { height: 12 },
});
