/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./index.tsx",
    "./App.tsx",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./services/**/*.{js,ts,jsx,tsx}",
    "./context/**/*.{js,ts,jsx,tsx}",
    "./hooks/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Pretendard Variable"', 'Pretendard', '-apple-system', 'BlinkMacSystemFont', '"Apple SD Gothic Neo"', '"Malgun Gothic"', 'sans-serif'],
        display: ['Hahmlet', '"Apple SD Gothic Neo"', '"Malgun Gothic"', 'serif'],
      },
      // Text colours keep at least 4.5:1 contrast on paper, surface and sunken
      colors: {
        paper: '#FBFAF7',   // page background
        surface: '#FFFFFF', // cards, inputs
        sunken: '#F3F1EB',  // quiet buttons, chips
        line: { DEFAULT: '#E5E1D8', strong: '#CDC7BA' },
        ink: { DEFAULT: '#24221E', soft: '#555148', mute: '#6B665B' },
        court: { DEFAULT: '#1F6B4F', deep: '#174F3B', tint: '#E8F1EC' }, // the one accent
        ball: '#DDE76B',    // only on the live court
        clay: { DEFAULT: '#A8482A', tint: '#F9EBE4' },
        danger: { DEFAULT: '#B3261E', tint: '#FBECEA' },
        warn: { DEFAULT: '#855600', tint: '#FBF2DD' },
        info: { DEFAULT: '#2A5A86', tint: '#EAF1F7' },
      },
      typography: {
        DEFAULT: {
          css: {
            color: '#24221E',
            maxWidth: 'none',
            p: {
              marginBottom: '0.75rem',
              lineHeight: '1.65',
            },
            ul: {
              paddingLeft: '1.25rem',
              marginBottom: '0.75rem',
            },
            li: {
              marginBottom: '0.375rem',
              lineHeight: '1.6',
            },
            hr: {
              borderColor: '#E5E1D8',
              marginTop: '1rem',
              marginBottom: '1rem',
            },
            h3: {
              fontSize: '1rem',
              fontWeight: '600',
              color: '#24221E',
              marginBottom: '0.5rem',
            },
            small: {
              color: '#6B665B',
              fontSize: '0.75rem',
            },
            sup: {
              fontSize: '0.7em',
              color: '#1F6B4F',
            },
            strong: {
              fontWeight: '600',
              color: '#24221E',
            },
          },
        },
      },
    }
  },
  plugins: [
    require('@tailwindcss/typography'),
    require('tailwindcss-animate'),
  ],
}
