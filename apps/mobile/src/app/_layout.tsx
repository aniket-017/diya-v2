import {
  Fraunces_400Regular,
  Fraunces_600SemiBold,
  Fraunces_600SemiBold_Italic,
} from '@expo-google-fonts/fraunces';
import { Caveat_500Medium, Caveat_700Bold } from '@expo-google-fonts/caveat';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { DarkTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { LockScreen } from '@/components/lock-screen';
import { startNotificationRouting, startNotificationSync } from '@/lib/device';
import { startLockSync } from '@/lib/lock';
import { UpdateSheet } from '@/components/update-sheet';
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
    Caveat_500Medium,
    Caveat_700Bold,
  });
  const hydrated = useHydrated();
  const onboarded = useStore((s) => s.onboarded);
  const lockEnabled = useStore((s) => s.appLock);
  const [unlocked, setUnlocked] = useState(false);
  const ready = fontsLoaded && hydrated;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Keep the native app lock in sync with the diary state.
  useEffect(() => {
    if (!hydrated) return;
    return startLockSync();
  }, [hydrated]);

  // Nightly reminders + "finish Diya Lock" nudges follow the diary state.
  useEffect(() => {
    if (!hydrated || !onboarded) return;
    return startNotificationSync(useStore.subscribe);
  }, [hydrated, onboarded]);

  // Tapping a notification opens its screen (the ritual, Diya Lock setup, today's plan).
  useEffect(() => {
    if (!ready || !onboarded) return;
    return startNotificationRouting((url) => setTimeout(() => router.push(url as never), 300));
  }, [ready, onboarded]);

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
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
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
            <Stack.Screen name="goals" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="capture" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="expense" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="water" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="voice-language" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="print" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          </Stack.Protected>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="onboarding" />
          </Stack.Protected>
        </Stack>
        {onboarded && (!lockEnabled || unlocked) ? <UpdateSheet /> : null}
        {onboarded && lockEnabled && !unlocked ? <LockScreen onUnlock={() => setUnlocked(true)} /> : null}
      </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
