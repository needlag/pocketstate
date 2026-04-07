import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: {
      pocketstate: resolve(__dirname, "../../packages/pocketstate/src/index.ts")
    }
  }
});
