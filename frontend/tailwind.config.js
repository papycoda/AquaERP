/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        aqua: {
          50: '#f0f9f9',
          100: '#d9f2f1',
          500: '#14b8a6',
          600: '#0d9488', // Primary Brand Color
          700: '#0f766e',
        },
        slate: {
          900: '#1e293b', // Sidebar & Headers
          950: '#0f172a',
        },
        coral: {
          500: '#f43f5e', // Destructive Actions
          600: '#e11d48',
        }
      },
      borderRadius: {
        'xl': '12px',
        '2xl': '16px',
      },
      boxShadow: {
        'soft': '0 2px 15px -3px rgba(0, 0, 0, 0.07), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
      }
    },
  },
  plugins: [],
}
