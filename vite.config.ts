import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/react-router') ||
            id.includes('/@tanstack/')
          ) {
            return 'react-vendor';
          }
          if (id.includes('/@codemirror/view/') || id.includes('/@codemirror/state/')) {
            return 'codemirror-core';
          }
          if (
            id.includes('/@codemirror/') ||
            id.includes('/@lezer/') ||
            id.includes('/@uiw/')
          ) {
            return 'codemirror-extras';
          }
          if (id.includes('/katex/')) {
            return 'katex-vendor';
          }
          if (id.includes('/mathjax-full/')) {
            return 'mathjax-vendor';
          }
          if (
            id.includes('/react-markdown/') ||
            id.includes('/remark-') ||
            id.includes('/rehype-') ||
            id.includes('/unified/') ||
            id.includes('/mdast-') ||
            id.includes('/hast') ||
            id.includes('/micromark')
          ) {
            return 'markdown-vendor';
          }
          if (id.includes('/lucide-react/')) {
            return 'icons-vendor';
          }
          if (id.includes('/socket.io-client/') || id.includes('/engine.io-')) {
            return 'realtime-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
