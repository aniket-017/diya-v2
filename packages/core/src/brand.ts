/** Design tokens shared by the mobile app and the website, so both stay on-brand. */
export const colors = {
  night: '#110E24',
  night2: '#1A1533',
  night3: '#241D42',
  line: 'rgba(255,255,255,0.08)',
  clay: '#C8643B',
  flame: '#FFB22C',
  flameDeep: '#FF8A1F',
  glow: '#FFE6A8',
  cream: '#FFF8EE',
  text: '#F7F2FF',
  muted: '#A39DC2',
  dim: '#6C6690',
  success: '#6EE7B7',
} as const;

export const moodMeta = {
  1: { label: 'Rough', color: '#7BA7FF' },
  2: { label: 'Low', color: '#B79CFF' },
  3: { label: 'Okay', color: '#6EE0C8' },
  4: { label: 'Good', color: '#FFC85A' },
  5: { label: 'Amazing', color: '#FF9A3C' },
} as const;

export const copy = {
  tagline: 'Keep the diya lit. Together.',
  litToday: 'Your diya is lit',
  lightIt: 'Light my diya',
} as const;
