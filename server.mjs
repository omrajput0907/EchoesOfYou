/**
 * Lightweight production server serving the built Vite app (`dist/`)
 * plus the privacy-safe `/api/shares` endpoints for short view-only links.
 *
 * Run: `npm run build && npm start`
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createShareHandler } from './shareStore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const SHARES_DIR = path.join(__dirname, '.shares');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

const handleShare = createShareHandler(SHARES_DIR);

http.createServer((req, res) => {
  handleShare(req, res, () => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    let filePath = path.join(DIST_DIR, rel);

    if (!filePath.startsWith(DIST_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        // SPA fallback to index.html so shared links like /?v=abc123 resolve cleanly
        filePath = path.join(DIST_DIR, 'index.html');
      }
      fs.readFile(filePath, (readErr, buf) => {
        if (readErr) {
          res.writeHead(404);
          res.end('Build not found. Run `npm run build` first.');
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable'
        });
        res.end(buf);
      });
    });
  });
}).listen(PORT, HOST, () => {
  console.log(`Typographic Portrait server running at http://${HOST}:${PORT}/`);
});
