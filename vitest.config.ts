import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    env: { DATABASE_URL: "file:./test.db" },
    // Tüm API testleri aynı SQLite dosyasını kullanır
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
