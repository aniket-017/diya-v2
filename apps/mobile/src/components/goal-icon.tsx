import { Image } from 'expo-image';
import { goalIcon, type Goal } from '@diya/core';

import { goalImg } from '@/lib/assets';

/** A goal's ceramic icon. */
export function GoalIconImg({ goal, size = 24 }: { goal: Pick<Goal, 'icon' | 'emoji'>; size?: number }) {
  return <Image source={goalImg[goalIcon(goal)]} style={{ width: size, height: size }} contentFit="contain" />;
}
