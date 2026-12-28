import { defineConfig } from 'vite';
import { content } from './build/content.js';

export default defineConfig({
  base: './', // works at a domain root or in a subfolder like /website/
  build: { assetsInlineLimit: 0 },
  plugins: [content()],
});
