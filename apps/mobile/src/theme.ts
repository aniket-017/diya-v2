import { colors as brand, moodMeta } from '@diya/core';

export const C = brand;
export { moodMeta };

export const F = {
  display: 'Fraunces_600SemiBold',
  displayItalic: 'Fraunces_600SemiBold_Italic',
  serif: 'Fraunces_400Regular',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  /** handwriting, for the diary page */
  hand: 'Caveat_500Medium',
  handBold: 'Caveat_700Bold',
} as const;

export const R = { sm: 12, md: 18, lg: 24, xl: 32, pill: 999 } as const;
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Max width so the layout stays phone-shaped on tablets and the web. */
export const MAX_W = 480;

/** The diary page: warm paper and ink. */
export const PAPER = {
  bg: '#FBF4E6',
  bg2: '#F4EAD5',
  line: 'rgba(120,96,160,0.16)',
  margin: 'rgba(214,107,77,0.35)',
  ink: '#2E2350',
  inkSoft: '#6B5F8E',
  tape: 'rgba(255,214,140,0.72)',
} as const;
