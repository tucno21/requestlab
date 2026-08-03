import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// The webview is built into ../media so the extension host can serve the
// production assets from within the VS Code webview sandbox.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  resolve: {
    alias: [
      // Exact matches first: @shared/messages lives at src/shared/messages,
      // while other @shared/* imports map to src/*.
      {
        find: '@shared/messages',
        replacement: fileURLToPath(new URL('../src/shared/messages', import.meta.url))
      },
      {
        find: '@shared/store/schema',
        replacement: fileURLToPath(new URL('../src/store/schema', import.meta.url))
      },
      {
        find: '@shared',
        replacement: fileURLToPath(new URL('../src', import.meta.url))
      }
    ]
  },
  build: {
    outDir: '../media',
    // `media/` also holds the activity-bar icon (activitybar-icon.svg); keep it
    // across builds instead of emptying the whole folder.
    emptyOutDir: false,
    sourcemap: false,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]'
      }
    }
  },
  // Monaco ships large WASM/web-worker assets; keep them as separate chunks.
  optimizeDeps: {
    include: ['monaco-editor']
  }
});
