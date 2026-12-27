import type { Config } from "tailwindcss";
import typography from "@tailwindcss/typography";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/*/web/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cosmic: {
          bg: "#0a0a0f",
          "bg-secondary": "#141420",
          foreground: "#e8e8f0",
          accent: "#6366f1",
          "accent-hover": "#818cf8",
          "text-muted": "#9ca3af",
        },
      },
      backgroundImage: {
        "cosmic-gradient": "radial-gradient(circle at 20% 50%, rgba(99, 102, 241, 0.1) 0%, transparent 50%), radial-gradient(circle at 80% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%), radial-gradient(circle at 40% 20%, rgba(59, 130, 246, 0.05) 0%, transparent 50%)",
      },
    },
  },
  plugins: [typography],
};
export default config;

