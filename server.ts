import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  extractPdfQuestionsService,
  generateQuestionsService,
} from './server/geminiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.post('/api/gemini/generate-questions', async (req: Request, res: Response) => {
    try {
      const headerKey = req.header('x-gemini-api-key');
      const questions = await generateQuestionsService(req.body ?? {}, headerKey);
      res.json({ questions });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal menghasilkan soal dengan Gemini AI.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/gemini/extract-pdf', async (req: Request, res: Response) => {
    try {
      const headerKey = req.header('x-gemini-api-key');
      const questions = await extractPdfQuestionsService(req.body ?? {}, headerKey);
      res.json({ questions });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal mengekstrak soal dari file PDF.';
      res.status(400).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server CBT Kelas 4 SD berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer();
