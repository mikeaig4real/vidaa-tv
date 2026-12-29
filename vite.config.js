import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  base: process.env.VITE_BASE || './',
  plugins: [preact()],
  build: {
    target: 'chrome74',
    cssTarget: 'chrome74',
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 4096
  }
});
