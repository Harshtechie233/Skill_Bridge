import colors from 'tailwindcss/colors.js';
import plugin from 'tailwindcss/plugin.js';

const brand = {
  50: '#eff5ff', 100: '#dce8fd', 200: '#bfd5fb', 300: '#93b8f7', 400: '#5f92f0', 500: '#3871e6',
  600: '#1a56db', 700: '#1746b3', 800: '#183b8c', 900: '#18336e', 950: '#111f45',
};
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const hues = { brand, gray: colors.gray, amber: colors.amber, red: colors.red, green: colors.green };

/** In dark mode light tints become deep ones and dark text becomes light, so pages need no dark version of their own. */
const flipped = (hue) => Object.fromEntries(SHADES.map((s) => [s, hue[s === 400 ? 400 : s === 600 ? 400 : 1000 - s]]));
const dark = {
  ...Object.fromEntries(['amber', 'red', 'green'].map((name) => [name, flipped(hues[name])])),
  brand: { 50: '#17274a', 100: '#1d3260', 200: '#274480', 300: '#34589f', 400: '#4a7fe0', 500: '#5f92f0', 600: '#6d9df3', 700: '#93b8f7', 800: '#bfd5fb', 900: '#dce8fd', 950: '#eff5ff' },
  gray: { 50: '#0c1220', 100: '#1f293b', 200: '#29354a', 300: '#3f4d65', 400: '#64728a', 500: '#8d99ac', 600: '#a7b2c3', 700: '#c2cbd8', 800: '#dae0e9', 900: '#f1f4f8', 950: '#ffffff' },
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
const variables = (set) => Object.fromEntries(Object.entries(set).flatMap(([name, hue]) => SHADES.map((s) => [`--${name}-${s}`, rgb(hue[s])])));
const fixed = (hex) => `rgb(${rgb(hex)} / <alpha-value>)`;
const surface = 'rgb(var(--surface) / <alpha-value>)';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'] },
      colors: Object.fromEntries(Object.keys(hues).map((name) => [name, Object.fromEntries(SHADES.map((s) => [s, `rgb(var(--${name}-${s}) / <alpha-value>)`]))])),
      // White as a background is a surface and changes; white as text does not. Buttons with white text keep their colour.
      backgroundColor: {
        white: surface,
        brand: { 600: fixed(brand[600]), 700: fixed(brand[700]) },
        red: { 600: fixed(colors.red[600]), 700: fixed(colors.red[700]), 800: fixed(colors.red[800]) },
      },
      borderColor: { white: surface },
      boxShadow: { card: '0 1px 2px 0 rgb(16 24 40 / 0.05)' },
    },
  },
  plugins: [plugin(({ addBase }) => addBase({
    ':root': { 'color-scheme': 'light', '--surface': '255 255 255', ...variables(hues) },
    '.dark': { 'color-scheme': 'dark', '--surface': rgb('#131b2b'), ...variables(dark) },
  }))],
};
