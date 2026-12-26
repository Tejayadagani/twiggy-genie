import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#fc8019",
          dark: "#e06b0a",
          soft: "#fff3e8",
        },
        swiggy: {
          green: "#1ba672",
          red: "#d93025",
          dark: "#282c3f",
        },
      },
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
