import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `base` must match the GitHub repo name so the app works on GitHub Pages
// (https://coderhellx.github.io/Semester-Organizer/).
export default defineConfig({
  plugins: [react()],
  base: "/Semester-Organizer/",
});
