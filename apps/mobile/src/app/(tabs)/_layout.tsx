import { Tabs } from 'expo-router/tabs';

import { TabBar } from '@/components/tab-bar';
import { C } from '@/theme';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(p) => <TabBar {...p} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.night } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="money" />
      <Tabs.Screen name="report" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}
