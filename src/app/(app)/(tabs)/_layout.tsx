import { Tabs } from 'expo-router/js-tabs';

import { LiftrTabBar } from '@/components/navigation/LiftrTabBar';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <LiftrTabBar {...props} />} screenOptions={{ headerShown: false, lazy: true }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="training" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
