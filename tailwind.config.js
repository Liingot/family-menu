/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#FDFBF7',
          100: '#FAF7F2',
          200: '#F2ECE1',
          300: '#E5DAC8',
        },
        warm: {
          500: '#D96B27',
          600: '#BE581B',
          700: '#9A4413',
        },
        herb: {
          500: '#2E7D5B',
          600: '#24664A',
        },
        ink: {
          900: '#2B2118',
          700: '#5C4D3E',
          500: '#8A7A69',
        },
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'sans-serif',
        ],
      },
      boxShadow: {
        soft: '0 6px 24px -6px rgba(43, 33, 24, 0.08)',
        bar: '0 10px 30px -8px rgba(43, 33, 24, 0.22)',
      },
    },
  },
  plugins: [],
};
