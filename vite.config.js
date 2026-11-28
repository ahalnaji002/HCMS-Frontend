import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

// A production build without VITE_API_URL would send every request to the
// frontend's own host and fail with no clear cause, so stop the build early.
function requireApiUrl(mode) {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const value = env.VITE_API_URL?.trim();

  if (!value) {
    throw new Error(
      "VITE_API_URL is not set. Set it to the backend URL (e.g. https://api.example.com) before `npm run build`.",
    );
  }
  if (!/^https?:\/\//.test(value)) {
    throw new Error(`VITE_API_URL must start with http:// or https:// (got "${value}").`);
  }
}

export default defineConfig(({ command, mode }) => {
  if (command === "build" && mode === "production") {
    requireApiUrl(mode);
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  };
});
