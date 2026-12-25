/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      colors: {
        surface: {
          50: '#FAFAFB',
          100: '#F5F5F7',
          200: '#EBEBF0',
          300: '#DDDDE3',
        },
        tomato: {
          50: '#FFF3EE',
          100: '#FFE4D6',
          500: '#F04E23',
          600: '#D8431B',
          700: '#B83513',
        },
        fresh: {
          50: '#ECFDF3',
          100: '#D1FAE5',
          500: '#16A34A',
          600: '#15803D',
          700: '#166534',
        },
        ink: {
          900: '#18181B',
          700: '#52525B',
          500: '#71717A',
        },
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'sans-serif',
        ],
      },
      boxShadow: {
        soft: '0 8px 30px -10px rgba(24, 24, 27, 0.08)',
        card: '0 2px 12px -3px rgba(24, 24, 27, 0.06), 0 0 0 1px rgba(24, 24, 27, 0.04)',
        'card-lg': '0 10px 28px -10px rgba(24, 24, 27, 0.16), 0 0 0 1px rgba(24, 24, 27, 0.05)',
        island: '0 16px 38px -10px rgba(24, 24, 27, 0.36), 0 4px 12px -4px rgba(24, 24, 27, 0.16)',
        sheet: '0 -12px 40px -12px rgba(24, 24, 27, 0.24)',
      },
    },
  },
  plugins: [],
};
