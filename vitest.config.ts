import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "server-only": fileURLToPath(
        new URL("./tests/server-only.ts", import.meta.url),
      ),
      "@lib": fileURLToPath(new URL("./lib", import.meta.url)),
      "@domain": fileURLToPath(new URL("./domain", import.meta.url)),
      "@server": fileURLToPath(new URL("./server", import.meta.url)),
      "@api": fileURLToPath(new URL("./src/api", import.meta.url)),
      "@desk": fileURLToPath(new URL("./components/desk", import.meta.url)),
      "@ui": fileURLToPath(new URL("./components/ui", import.meta.url)),
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    setupFiles: ["./tests/setup.ts"],
  },
});
