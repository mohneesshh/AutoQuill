/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{tsx,ts,html}', './*.html'],
  theme: {
    extend: {
      colors: {
        quill: {
          50: '#f0f5ff',
          100: '#e0ebff',
          200: '#c7d9fe',
          300: '#a4c0fd',
          400: '#7a9ef9',
          500: '#5b7cf3',
          600: '#4058e7',
          700: '#3445d3',
          800: '#2d3aab',
          900: '#2a3587',
          950: '#1d2152',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
