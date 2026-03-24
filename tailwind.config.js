/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        butter: {
          50:  '#FFFDF5',
          100: '#FFF9E3',   // Primary background
          200: '#FFF3C4',
          300: '#FFE99E',
          400: '#FFD966',
          500: '#FFC933',
        },
        crimson: {
          50:  '#FFF0F0',
          100: '#FFD6D6',
          200: '#FF9999',
          300: '#FF5555',
          400: '#CC0000',
          500: '#8B0000',   // Primary accent — Dark Red
          600: '#6B0000',
          700: '#4A0000',
          800: '#2A0000',
          900: '#0A0000',
        },
        ivory: '#FDFBF4',
        parchment: '#F5EFD8',
        slate: {
          dental: '#2C3240',   // rich dark for text
        },
      },
      fontFamily: {
        serif:   ['Playfair Display', 'Georgia', 'serif'],
        display: ['Cormorant Garamond', 'Playfair Display', 'serif'],
        sans:    ['DM Sans', 'Helvetica Neue', 'sans-serif'],
        mono:    ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      fontSize: {
        'display-xl': ['4.5rem', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
        'display-lg': ['3.5rem', { lineHeight: '1.15', letterSpacing: '-0.015em' }],
        'display-md': ['2.5rem', { lineHeight: '1.2',  letterSpacing: '-0.01em'  }],
      },
      boxShadow: {
        'academic': '0 1px 3px rgba(44,50,64,0.08), 0 4px 16px rgba(44,50,64,0.06)',
        'panel':    '0 2px 8px rgba(139,0,0,0.08), 0 8px 32px rgba(44,50,64,0.10)',
        'card':     '0 1px 2px rgba(44,50,64,0.06), 0 4px 12px rgba(44,50,64,0.08)',
      },
      borderRadius: {
        'academic': '2px',
        'panel':    '6px',
      },
      backgroundImage: {
        'grain': "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E\")",
      },
    },
  },
  plugins: [],
}
