import { defineConfig } from 'vite';
import { content } from './build/content.js';

export default defineConfig({
  base: './', // works at a domain root or in a subfolder like /website/
  appType: 'mpa',
  build: {
    assetsInlineLimit: 0,
    rolldownOptions: { input: ['index.html', 'press/index.html'] },
  },
  plugins: [content()],
});
