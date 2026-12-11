import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { lockHealth, lockSupported, native } from './lock';
import { useStore } from './store';

/** Web preview only (/?nudge=1): behave like the Android app so the setup UI can be reviewed. */
export const previewLock = Platform.OS === 'web' && typeof location !== 'undefined' && /[?&]nudge=1/.test(location.search);

/** Live lock setup state; re-checks the Android permission whenever the app comes back to the front. */
export function useLockHealth() {
  const [serviceOn, setServiceOn] = useState(() => (lockSupported ? !!native?.isServiceEnabled() : false));
  const lock = useStore((s) => s.lock); // re-render on lock changes
  const [, setTick] = useState(0);
  const refresh = useCallback(() => {
    if (lockSupported) setServiceOn(!!native?.isServiceEnabled());
    setTick((n) => n + 1); // battery / running state are read fresh on render
  }, []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      refresh();
      setTimeout(refresh, 1200); // Android updates some settings a moment after we come back
    });
    const id = setInterval(refresh, 10000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, [refresh]);
  void lock;
  const h = lockHealth(serviceOn);
  return { ...h, supported: h.supported || previewLock, refresh };
}
