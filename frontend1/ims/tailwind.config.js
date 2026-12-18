module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: 'var(--primary-color, #0a4d4c)',
        accent: 'var(--accent-color, #10b981)',
        reviewed: {
          bg: 'var(--status-reviewed-bg, #d1fae5)',
          border: 'var(--status-reviewed-border, #a7f3d0)',
          text: 'var(--status-reviewed-text, #065f46)',
          strong: 'var(--status-reviewed-strong, #064e3b)',
        },
        awaiting: {
          bg: 'var(--status-awaiting-bg, #fef3c7)',
          border: 'var(--status-awaiting-border, #fde68a)',
          text: 'var(--status-awaiting-text, #92400e)',
          strong: 'var(--status-awaiting-strong, #78350f)',
        },
        danger: {
          bg: 'var(--status-error-bg, #ffe2e2)',
          border: 'var(--status-error-border, #fecaca)',
          text: 'var(--status-error-text, #991b1b)',
          icon: 'var(--status-error-icon, #dc2626)',
        },
        info: {
          bg: 'var(--status-info-bg, #e0f2fe)',
          border: 'var(--status-info-border, #bae6fd)',
          text: 'var(--status-info-text, #075985)',
          icon: 'var(--status-info-icon, #0284c7)',
        },
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgb(0 0 0 / 0.03)',
        '2xs': '0 0 0 1px rgb(0 0 0 / 0.03)',
      },
      backdropBlur: {
        xs: '4px',
      },
      spacing: {
        '4.5': '1.125rem',
        '18': '4.5rem',
      },
      keyframes: {
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'slide-in-from-top-2': { '0%': { transform: 'translateY(-0.5rem)', opacity: '0' }, '100%': { transform: 'translateY(0)', opacity: '1' } },
        'slide-in-from-right': { '0%': { transform: 'translateX(1rem)', opacity: '0' }, '100%': { transform: 'translateX(0)', opacity: '1' } },
        'zoom-in': { '0%': { opacity: '0', transform: 'scale(0.95)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
      },
      animation: {
        'fade-in': 'fade-in 0.15s ease-out',
        'slide-in-from-top-2': 'slide-in-from-top-2 0.15s ease-out',
        'slide-in-from-right': 'slide-in-from-right 0.2s ease-out',
        'zoom-in-75': 'zoom-in 0.15s ease-out',
        'zoom-in-95': 'zoom-in 0.15s ease-out',
      },
    },
  },
  plugins: [],
};
