import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwind()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "firestore", test: /node_modules\/@firebase\/firestore/ },
            {
              name: "charts",
              test: /node_modules\/(recharts|victory-vendor)\//,
            },
          ],
        },
      },
    },
  },
});
