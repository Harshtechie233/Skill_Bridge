/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'] },
      colors: {
        brand: {
          50: '#eff5ff', 100: '#dce8fd', 200: '#bfd5fb', 300: '#93b8f7', 400: '#5f92f0', 500: '#3871e6',
          600: '#1a56db', 700: '#1746b3', 800: '#183b8c', 900: '#18336e', 950: '#111f45',
        },
      },
      boxShadow: { card: '0 1px 2px 0 rgb(16 24 40 / 0.05)' },
    },
  },
  plugins: [],
};
