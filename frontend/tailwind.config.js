/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        abyss: { DEFAULT: "#06202B", 800: "#0A2F3D", 700: "#0F4052" },
        tide: { DEFAULT: "#0E7C86", 600: "#0B646C", 100: "#D5EEF0" },
        glass: "#7FD6C2",
        buoy: { DEFAULT: "#F2994A", dark: "#C9731F" },
        coral: "#E5584F",
        mist: "#EEF4F5",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', "system-ui", "sans-serif"],
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
