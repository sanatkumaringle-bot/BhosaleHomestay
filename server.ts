import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import adminHandler from './api/admin.js';
import notFoundHandler from './api/not-found.js';
import publicHandler from './api/public.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Strict noindex header on /admin page routes (API routes set their own headers)
  app.use('/admin', (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Delegate /api/* directly to the exact same Vercel serverless function handlers
  app.use('/api/public', (req, res) => {
    void publicHandler(req, res);
  });
  app.use('/api/admin', (req, res) => {
    void adminHandler(req, res);
  });
  app.use('/api', (req, res) => {
    void notFoundHandler(req, res);
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));

    // SPA fallback for all non-API routes
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(500).send('Application build missing. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Bhosale Holiday and Stay server running on http://0.0.0.0:${PORT} (${
        isProduction ? 'production' : 'development'
      }${process.env.DEMO_MODE === 'true' ? ' · DEMO_MODE' : ''})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
