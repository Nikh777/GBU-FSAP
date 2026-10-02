/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        gbu: {
          maroon: {
            DEFAULT: '#800000',
            50: '#FDF2F2',
            100: '#FBE8E8',
            200: '#F5C6C6',
            300: '#E99B9B',
            400: '#D66A6A',
            500: '#BA3D3D',
            600: '#9B1C1C',
            700: '#800000',
            800: '#660000',
            900: '#4D0000',
          },
          surface: '#FFFFFF',
          stone: {
            50: '#FAFAF9',
            100: '#F5F5F4',
            200: '#E7E5E4',
            300: '#D6D3D1',
            400: '#A8A29E',
            500: '#78716C',
            600: '#57534E',
            700: '#44403C',
            800: '#292524',
            900: '#1C1917',
          },
          text: {
            primary: '#1A1A1A',
            secondary: '#525252',
            muted: '#737373',
          }
        },
      },
      borderRadius: {
        'none': '0',
        'xs': '2px',
        'sm': '3px',
        'DEFAULT': '4px',
        'md': '6px',
        'lg': '8px',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'subtle': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'hairline': '0 0 0 1px rgba(0, 0, 0, 0.05)',
        'elevated': '0 4px 12px -2px rgba(0, 0, 0, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04)',
      },
    },
  },
  plugins: [],
};
