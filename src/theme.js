import { createContext, useContext } from 'react';

export const palettes = {
  light: {
    dark: false,
    bg: '#f5f6f3',
    surface: '#ffffff',
    surface2: '#eef1ec',
    text: '#1c2321',
    muted: '#66706b',
    line: '#e1e5df',
    accent: '#1f6f5c',
    accentInk: '#ffffff',
    accentSoft: '#e3f0eb',
    pos: '#16794a',
    neg: '#c0392b',
    warn: '#b26a00',
    overlay: 'rgba(10,15,12,0.45)',
    c1: '#2f6fdb', c2: '#7a4fd0', c3: '#d19a16', c4: '#d4603a', c5: '#1f9d8a', c6: '#8a8f98',
  },
  dark: {
    dark: true,
    bg: '#111513',
    surface: '#1a1f1d',
    surface2: '#232a27',
    text: '#e7ece9',
    muted: '#9aa5a0',
    line: '#2d3532',
    accent: '#3fb394',
    accentInk: '#0b1411',
    accentSoft: '#1c332c',
    pos: '#4cc98a',
    neg: '#ff7b6b',
    warn: '#f0b04a',
    overlay: 'rgba(0,0,0,0.6)',
    c1: '#5b93f0', c2: '#a07ef0', c3: '#e8b53a', c4: '#ef8460', c5: '#3cc4ae', c6: '#a3a9b2',
  },
};

export const ThemeContext = createContext(palettes.light);
export const useTheme = () => useContext(ThemeContext);

/** Colour for a gain/loss value. */
export function toneColor(t, v) {
  if (v > 0.5) return t.pos;
  if (v < -0.5) return t.neg;
  return t.muted;
}
