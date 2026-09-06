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
      keyframes: {
        fadeInUp: {
          "0%":   { opacity: "0", transform: "translateY(28px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%":   { opacity: "0" },
          "100%": { opacity: "1" },
        },
        marquee: {
          "0%":   { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        scaleIn: {
          "0%":   { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        stepEnter: {
          "0%":   { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        kenburns: {
          "0%":   { transform: "scale(1) translateY(0)" },
          "100%": { transform: "scale(1.08) translateY(-6px)" },
        },
        rise: {
          "0%":   { opacity: "0", transform: "translateY(28px)", filter: "blur(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)", filter: "blur(0)" },
        },
      },
      animation: {
        "fade-in-up":   "fadeInUp 0.65s ease-out forwards",
        "fade-in":      "fadeIn 0.5s ease-out forwards",
        "marquee":      "marquee 30s linear infinite",
        "marquee-slow": "marquee 55s linear infinite",
        "scale-in":     "scaleIn 0.5s ease-out forwards",
        "step-enter":   "stepEnter 0.18s ease-out forwards",
        "kenburns":     "kenburns 22s ease-in-out infinite alternate",
        "rise":         "rise 1s cubic-bezier(0.22, 1, 0.36, 1) forwards",
      },
      // ─── Système z-index centralisé ─────────────────────────────────────
      zIndex: {
        dropdown:      "100",
        drawer:        "200",
        modal:         "300",
        toast:         "400",
        "session-modal": "500",
      },
    },
  },
  plugins: [],
};
