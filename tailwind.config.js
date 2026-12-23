/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: {
          50: '#FAF7F0',
          100: '#F2EEE4',
          200: '#E8E2D4',
          300: '#D8D0BE',
          ink: '#151412',
          muted: '#5C584F'
        },
        carbon: {
          950: '#0C0C0B',
          900: '#0F0F0E',
          850: '#141413',
          800: '#1A1917',
          750: '#21201D',
          700: '#2E2C28',
          600: '#423F39',
          bone: '#F4F1EA',
          dim: '#A39E93'
        },
        intl: {
          orange: '#FF4D1C',
          orangeDark: '#D93A0E',
          cobalt: '#2563EB',
          emerald: '#10B981',
          amber: '#F59E0B'
        }
      },
      fontFamily: {
        serif: ['"Fraunces"', 'Georgia', '"Times New Roman"', 'serif'],
        sans: ['"Space Grotesk"', '"Segoe UI Variable"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Code"', 'Consolas', 'monospace']
      },
      animation: {
        ticker: 'ticker 60s linear infinite',
        'fade-in': 'fadeIn 0.28s ease-out',
        'led-blink': 'ledBlink 1.8s ease-in-out infinite'
      },
      keyframes: {
        ticker: {
          '0%': { transform: 'translate3d(0, 0, 0)' },
          '100%': { transform: 'translate3d(-50%, 0, 0)' }
        },
        fadeIn: {
          '0%': { opacity: '0', transform: 'translate3d(0, 3px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' }
        },
        ledBlink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' }
        }
      }
    }
  },
  plugins: []
};
