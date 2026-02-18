/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#15132B',
          soft: '#3F3B57',
          muted: '#77738E',
          faint: '#A5A1B8',
        },
        primary: {
          DEFAULT: '#6C4EF6',
          dark: '#5638D8',
          soft: '#8B72FF',
          pale: '#EDE8FF',
          wash: '#F6F2FF',
        },
        canvas: '#F7F5FF',
        surface: '#FFFFFF',
        lilac: '#F0ECFF',
        success: {
          DEFAULT: '#12B981',
          soft: '#D9F8EC',
          dark: '#07855B',
        },
        danger: {
          DEFAULT: '#F04438',
          soft: '#FDE9E7',
          dark: '#B42318',
        },
        warning: {
          DEFAULT: '#F59E0B',
          soft: '#FEF3D7',
          dark: '#B45309',
        },
        line: '#ECE9F5',
      },
      borderRadius: {
        '4xl': '28px',
        '5xl': '34px',
      },
      fontFamily: {
        sans: ['PlusJakartaSans_400Regular'],
        'sans-medium': ['PlusJakartaSans_500Medium'],
        'sans-semibold': ['PlusJakartaSans_600SemiBold'],
        'sans-bold': ['PlusJakartaSans_700Bold'],
        'sans-extrabold': ['PlusJakartaSans_800ExtraBold'],
      },
      boxShadow: {
        card: '0 14px 36px rgba(47, 35, 96, 0.07)',
        float: '0 18px 34px rgba(108, 78, 246, 0.30)',
      },
    },
  },
  plugins: [],
};
