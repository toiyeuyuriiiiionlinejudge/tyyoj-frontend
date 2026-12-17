import fs from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const COMPRESSIBLE_EXT_RE = /\.(?:js|css|svg|html|json|xml|txt)$/i;

function precompressGzipPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'tyyoj-precompress-gzip',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const walk = async (dir: string): Promise<void> => {
        const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
        await Promise.all(
          entries.map(async (entry) => {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              await walk(full);
              return;
            }
            if (!COMPRESSIBLE_EXT_RE.test(entry.name)) return;
            const raw = await fs.readFile(full);
            if (raw.byteLength < 256) return;
            const gz = gzipSync(raw, { level: 9 });
            if (gz.byteLength < raw.byteLength) {
              await fs.writeFile(`${full}.gz`, gz);
            }
          }),
        );
      };
      await walk(outDir);
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), precompressGzipPlugin()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    manifest: true,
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
