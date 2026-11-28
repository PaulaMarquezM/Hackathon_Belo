import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      // Colores de marca tomados de belo.app: violeta #5300DA y menta #00FFB2.
      colors: {
        violeta: {
          50: "#F4EEFF",
          100: "#E7DBFF",
          200: "#CDB5FF",
          DEFAULT: "#5300DA",
          600: "#5300DA",
          700: "#4300B2",
          800: "#33008A",
          900: "#220060",
        },
        menta: {
          50: "#E5FFF7",
          100: "#C2FFEC",
          DEFAULT: "#00FFB2",
          400: "#00FFB2",
          600: "#00C78B",
          800: "#007A55",
          900: "#004D36",
        },
        fondo: "#FAFAFA",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
