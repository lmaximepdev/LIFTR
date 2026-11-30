import { useInfiniteQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Users } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, ErrorState, LoadingView, SegmentedControl, confirm, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchConnections, removeFollower } from '@/features/social/api';
import { UserRow } from '@/features/social/components/UserRow';
import { useProfile } from '@/features/social/hooks';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { useTheme } from '@/theme/ThemeProvider';

export default function ConnectionsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ username: string; tab?: 'followers' | 'following' }>();
  const [tab, setTab] = useState<'followers' | 'following'>(params.tab ?? 'followers');
  const profile = useProfile(params.username);
  const userId = profile.data?.profile.id;
  const list = useInfiniteQuery({
    queryKey: queryKeys.connections(userId ?? 'none', tab),
    enabled: !!userId,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchConnections(userId!, tab, pageParam),
    getNextPageParam: (last, pages) => (last.length < 50 ? undefined : pages.length * 50),
  });
  const rows = useMemo(() => (list.data?.pages.flat() ?? []).filter((r) => r.user), [list.data]);
  const isMine = userId === user?.id;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: `@${params.username}` }} />
      <View style={styles.tabs}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'followers', label: t('profile.followers') },
            { value: 'following', label: t('profile.following') },
          ]}
        />
      </View>
      {list.isLoading || profile.isLoading ? (
        <LoadingView />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <FlashList
          data={rows}
          keyExtractor={(r) => r.user!.id}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
          ListEmptyComponent={<EmptyState icon={Users} title={t('explore.noResults')} />}
          renderItem={({ item }) => (
            <UserRow
              user={item.user!}
              right={
                isMine && tab === 'followers' ? (
                  <Button
                    title={t('common.remove')}
                    variant="secondary"
                    size="sm"
                    onPress={async () => {
                      const ok = await confirm({ title: t('follow.removeFollower'), message: item.user!.display_name, confirmLabel: t('common.remove'), cancelLabel: t('common.cancel'), destructive: true });
                      if (!ok) return;
                      try {
                        await removeFollower(user!.id, item.user!.id);
                        await list.refetch();
                      } catch (error) {
                        toast.error(t(errorKey(error)));
                      }
                    }}
                  />
                ) : undefined
              }
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, tabs: { padding: 16 } });
