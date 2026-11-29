import { generateQuestionsService } from '../../server/geminiService';

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const rawHeader = req.headers['x-gemini-api-key'];
    const headerKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const questions = await generateQuestionsService(req.body ?? {}, headerKey);
    res.status(200).json({ questions });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Gagal menghasilkan soal dengan Gemini AI.';
    res.status(400).json({ error: message });
  }
}
