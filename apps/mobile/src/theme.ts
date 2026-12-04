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
} as const;

export const R = { sm: 12, md: 18, lg: 24, xl: 32, pill: 999 } as const;
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Max width so the layout stays phone-shaped on tablets and the web. */
export const MAX_W = 480;
