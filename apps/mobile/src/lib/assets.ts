import type { DiyaState, Mood } from '@diya/core';

export const img = {
  lit: require('../../assets/images/diya-lit.webp'),
  content: require('../../assets/images/diya-content.webp'),
  unlit: require('../../assets/images/diya-unlit.webp'),
  dim: require('../../assets/images/diya-dim.webp'),
  blazing: require('../../assets/images/diya-blazing.webp'),
  celebrate: require('../../assets/images/diya-celebrate.webp'),
  cheer: require('../../assets/images/diya-cheer.webp'),
  jodi: require('../../assets/images/jodi.webp'),
  onboard1: require('../../assets/images/onboard-1.jpg'),
  onboard2: require('../../assets/images/onboard-2.jpg'),
  onboard3: require('../../assets/images/onboard-3.jpg'),
  onboardNight: require('../../assets/images/onboard-night.jpg'),
  backdrop: require('../../assets/images/backdrop.jpg'),
  dawn: require('../../assets/images/backdrop-dawn.jpg'),
  thinking: require('../../assets/images/diya-thinking.webp'),
  glow: require('../../assets/images/glow.png'),
  skyGlow: require('../../assets/images/sky-glow.png'),
};

export const moodImg: Record<Mood, number> = {
  1: require('../../assets/images/mood-1.webp'),
  2: require('../../assets/images/mood-2.webp'),
  3: require('../../assets/images/mood-3.webp'),
  4: require('../../assets/images/mood-4.webp'),
  5: require('../../assets/images/mood-5.webp'),
};

/** Picks the right diya picture for a state + streak. */
export function diyaImage(state: DiyaState, streak = 0) {
  if (state === 'unlit') return img.unlit;
  if (state === 'dim') return img.dim;
  if (streak >= 30) return img.blazing;
  return img.lit;
}
