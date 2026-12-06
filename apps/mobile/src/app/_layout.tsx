import {
  Fraunces_400Regular,
  Fraunces_600SemiBold,
  Fraunces_600SemiBold_Italic,
} from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { DarkTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { LockScreen } from '@/components/lock-screen';
import { startLockSync } from '@/lib/lock';
import { useHydrated, useStore } from '@/lib/store';
import { C } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.night, card: C.night, primary: C.flame } };

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Fraunces_400Regular,
    Fraunces_600SemiBold,
    Fraunces_600SemiBold_Italic,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const hydrated = useHydrated();
  const onboarded = useStore((s) => s.onboarded);
  const lockEnabled = useStore((s) => s.appLock);
  const [unlocked, setUnlocked] = useState(false);
  const ready = fontsLoaded && hydrated;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Never leave users on a blank splash if fonts/storage hang (common in Expo Go).
  useEffect(() => {
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, []);

  // Keep the native app lock in sync with the diary state.
  useEffect(() => {
    if (!hydrated) return;
    return startLockSync();
  }, [hydrated]);

  // Re-lock when the app goes to the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') setUnlocked(false);
    });
    return () => sub.remove();
  }, []);

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.night }} />;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.night }}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.night }, animation: 'fade' }}>
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="ritual" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="plan" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="gate" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="lit" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
            <Stack.Screen name="lock-setup" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="buddy" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="invite" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          </Stack.Protected>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="onboarding" />
          </Stack.Protected>
        </Stack>
        {onboarded && lockEnabled && !unlocked ? <LockScreen onUnlock={() => setUnlocked(true)} /> : null}
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
