/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        claw: {
          50:  "#f0fdf6",
          100: "#dcfce9",
          200: "#bbf7d4",
          300: "#86efad",
          400: "#4ade7f",
          500: "#22c55e",
          600: "#16a34a",
          700: "#15803c",
          800: "#166533",
          900: "#14532b",
          950: "#052e14",
        },
        surface: {
          0:   "#0a0a0b",
          1:   "#111113",
          2:   "#18181b",
          3:   "#1f1f23",
          4:   "#27272c",
        },
      },
      fontFamily: {
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
    },
  },
  plugins: [],
};
