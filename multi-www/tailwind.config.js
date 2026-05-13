/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          50:  "#FAFAF9",
          100: "#F5F3F0",
          500: "#3D3D3D",
          600: "#1C1C1C",
          700: "#111111",
        },
        stone: {
          50:  "#FAFAF9",
          100: "#F5F5F4",
          200: "#E7E5E4",
          300: "#D6D3D1",
          400: "#A8A29E",
          500: "#78716C",
          600: "#57534E",
          700: "#44403C",
          800: "#292524",
          900: "#1C1917",
        },
        // ─── Couleur accent — terracotta chaud ───────────────────────────
        accent: {
          50:  "#FDF7F3",
          100: "#FAE9DE",
          200: "#F4CCBA",
          300: "#ECA888",
          400: "#E08054",
          500: "#C26840",  // couleur principale
          600: "#A55330",
          700: "#883F24",
          800: "#6B2F1A",
          900: "#4D200E",
        },
      },
      fontFamily: {
        serif: ["Cormorant Garamond", "Georgia", "serif"],
        sans:  ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
