import { useColorScheme } from 'react-native';

const palette = {
  light: {
    background: '#F6F4EF',
    card: '#FFFFFF',
    text: '#1B1F1D',
    muted: '#6B716D',
    border: '#E4E0D6',
    accent: '#1F6F54',
    onAccent: '#FFFFFF',
    positive: '#1F6F54',
    negative: '#B4432F',
    chip: '#ECE8DD',
  },
  dark: {
    background: '#121513',
    card: '#1C201E',
    text: '#F1F0EB',
    muted: '#9AA19C',
    border: '#2C322F',
    accent: '#5FC79E',
    onAccent: '#0C1410',
    positive: '#5FC79E',
    negative: '#F08B74',
    chip: '#262B28',
  },
} as const;

export type Theme = { [K in keyof typeof palette.light]: string };

export function useTheme(): Theme {
  return palette[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, pill: 999 } as const;
/** On wide screens (the web app on a laptop) content stays in a readable column. */
export const MAX_WIDTH = 560;
