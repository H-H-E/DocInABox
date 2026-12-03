import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'production-csp',
    transformIndexHtml(html, context) {
      // Vite development HMR injects styles/scripts; the strict deployed CSP
      // remains in every production build and is exercised by browser tests.
      return context.server ? html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, '') : html;
    },
  }],
  worker: { format: 'iife' },
  build: { target: 'es2022', sourcemap: true },
  server: {
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
  },
  preview: {
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
  },
});
