/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}', './public/index.html'],
  // Bucket color classes stored in the `buckets` table that no longer appear in source.
  safelist: [
    'bg-[#2A6BFF]',
    'text-[#2A6BFF]',
    'border-[#2A6BFF]',
    'bg-[rgba(42,107,255,0.15)]',
    'bg-[rgba(42,107,255,0.13)]',
    'border-[rgba(42,107,255,0.31)]',
    'border-[rgba(42,107,255,0.27)]',
    'shadow-[0_0_0_1px_rgba(42,107,255,0.5)]',
  ],
  theme: {
    extend: {
      colors: {
        ctrl: Object.fromEntries(
          [
            'bg', 'bg2', 'bg3', 'panel', 'panel2', 'panel3', 'border', 'border2',
            'accent', 'accent2', 'text', 'text2', 'text3',
            'danger', 'success', 'warning', 'info', 'violet', 'orange', 'overlay',
          ].map(name => [name, `rgb(var(--ctrl-${name}) / <alpha-value>)`])
        ),
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: 'var(--ctrl-shadow-card)',
        pop: 'var(--ctrl-shadow-pop)',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        slideIn: {
          from: { opacity: '0', transform: 'translateX(-12px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        pulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.4' },
        },
        glow: {
          '0%, 100%': { boxShadow: '0 0 8px rgba(42,107,255,0.3)' },
          '50%': { boxShadow: '0 0 20px rgba(42,107,255,0.6)' },
        },
        glitch: {
          '0%': { clipPath: 'inset(0 0 98% 0)', transform: 'translate(-2px, 0)' },
          '20%': { clipPath: 'inset(30% 0 50% 0)', transform: 'translate(2px, 0)' },
          '40%': { clipPath: 'inset(60% 0 20% 0)', transform: 'translate(-1px, 0)' },
          '60%': { clipPath: 'inset(80% 0 5% 0)', transform: 'translate(1px, 0)' },
          '80%': { clipPath: 'inset(10% 0 80% 0)', transform: 'translate(-2px, 0)' },
          '100%': { clipPath: 'inset(0 0 98% 0)', transform: 'translate(0, 0)' },
        },
        badgePop: {
          '0%': { transform: 'scale(0)' },
          '70%': { transform: 'scale(1.2)' },
          '100%': { transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        slideUp: {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out forwards',
        'slide-in': 'slideIn 0.25s ease forwards',
        'pulse-slow': 'pulse 1.5s infinite',
        glow: 'glow 2s infinite',
        glitch: 'glitch 4s infinite',
        'badge-pop': 'badgePop 0.3s ease',
        'slide-up': 'slideUp 0.3s cubic-bezier(0.4,0,0.2,1)',
      },
    },
  },
  plugins: [
    ({ addVariant }) => {
      addVariant('light', ":root[data-theme='light'] &")
    },
  ],
}
