/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        nexus: {
          950: 'var(--nexus-950)',
          900: 'var(--nexus-900)',
          800: 'var(--nexus-800)',
          700: 'var(--nexus-700)',
          600: 'var(--nexus-600)',
          500: 'var(--nexus-500)',
          400: 'var(--nexus-400)',
          300: 'var(--nexus-300)',
          200: 'var(--nexus-200)',
          100: 'var(--nexus-100)',
        },
        accent: {
          blue: 'var(--accent-blue)',
          cyan: 'var(--accent-cyan)',
          green: 'var(--accent-green)',
          yellow: 'var(--accent-yellow)',
          red: 'var(--accent-red)',
          purple: 'var(--accent-purple)',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'glow-blue': '0 0 20px rgba(56, 189, 248, 0.15)',
        'glow-red': '0 0 20px rgba(248, 113, 113, 0.2)',
        'glow-yellow': '0 0 20px rgba(250, 204, 21, 0.15)',
        'inner-glow': 'inset 0 0 30px rgba(56, 189, 248, 0.05)',
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};
