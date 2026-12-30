import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // relative links, so the built page works from any folder on a static host
  plugins: [react()],
});
