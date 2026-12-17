import { defineConfig } from "vite";

export default defineConfig({
  base: "/insect-ai-field-guide/",

  worker: {
    format: "es"
  }
});
