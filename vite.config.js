import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createShareHandler } from './shareStore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sharesDir = path.join(__dirname, '.shares');

function shareApiPlugin() {
  const handler = createShareHandler(sharesDir);
  return {
    name: 'typographic-portrait-share-api',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    }
  };
}

export default defineConfig({
  plugins: [react(), shareApiPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173
  },
  preview: {
    host: '127.0.0.1',
    port: 4173
  }
});
