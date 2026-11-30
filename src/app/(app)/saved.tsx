import { FlashList } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { Bookmark } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui';
import { PostCard } from '@/features/social/components/PostCard';
import { useSavedPosts } from '@/features/social/hooks';
import { useTheme } from '@/theme/ThemeProvider';

export default function SavedPostsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const saved = useSavedPosts();
  const posts = useMemo(() => saved.data?.pages.flat() ?? [], [saved.data]);
  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: t('feed.saved') }} />
      {saved.isLoading ? (
        <View style={styles.list}>
          <CardSkeleton />
        </View>
      ) : saved.error ? (
        <ErrorState error={saved.error} onRetry={() => void saved.refetch()} />
      ) : (
        <FlashList
          data={posts}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => <PostCard post={item} />}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          onEndReached={() => saved.hasNextPage && !saved.isFetchingNextPage && void saved.fetchNextPage()}
          ListEmptyComponent={<EmptyState icon={Bookmark} title={t('post.noSaved')} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, list: { padding: 12 }, sep: { height: 12 } });
