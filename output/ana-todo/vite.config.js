import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [react(), tailwindcss()],
  define: { __STANDALONE__: JSON.stringify(mode === "web") },
  worker: { format: "es" },
  // เว็บเวอร์ชันแยก (mode web) ออกที่ dist-web เพื่อไม่ปนกับไฟล์ของอาร์ติแฟกต์
  build: { chunkSizeWarningLimit: 900, outDir: mode === "web" ? "dist-web" : "dist" }
}));
