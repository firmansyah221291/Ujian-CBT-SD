import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface GeneratedQuestionSchemaItem {
  tipe: string;
  pertanyaan: string;
  bobot: number;
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  statements?: string[];
  statementAnswers?: string[];
  leftItems?: string[];
  rightItems?: string[];
  matchingPairs?: number[];
  acceptedAnswers?: string[];
  rubric?: string;
}

function getAiClient(req: Request): GoogleGenAI {
  const headerKey = req.header('x-gemini-api-key')?.trim();
  const apiKey = headerKey || process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      'Gemini API Key belum diisi. Silakan masukkan Gemini API Key Anda di kolom pengaturan BYOK atau konfigurasi server.'
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeToRawQuestion(item: GeneratedQuestionSchemaItem, index: number) {
  const rawType = String(item.tipe || 'PG')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');

  let tipe = 'PG';
  if (rawType.includes('KOMPLEKS')) tipe = 'PG_KOMPLEKS';
  else if (rawType.includes('LEBIH_DARI_SATU')) tipe = 'PILIHAN_LEBIH_DARI_SATU';
  else if (rawType.includes('BENAR') || rawType === 'BS') tipe = 'BENAR_SALAH';
  else if (rawType.includes('JODOH') || rawType === 'MATCHING') tipe = 'MENJODOHKAN';
  else if (rawType.includes('ISIAN')) tipe = 'ISIAN_SINGKAT';
  else if (rawType.includes('URAIAN') || rawType === 'ESAI') tipe = 'URAIAN';

  const bobot = Number(item.bobot) > 0 ? Number(item.bobot) : tipe === 'URAIAN' ? 10 : 5;
  let opsiData = '{}';
  let kunciData = '{}';

  if (tipe === 'PG') {
    const options =
      Array.isArray(item.options) && item.options.length >= 2
        ? item.options.slice(0, 4)
        : ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'];
    while (options.length < 4) {
      options.push(`Pilihan ${String.fromCharCode(65 + options.length)}`);
    }
    const correctIndex =
      typeof item.correctIndex === 'number' &&
      item.correctIndex >= 0 &&
      item.correctIndex < options.length
        ? item.correctIndex
        : 0;
    opsiData = JSON.stringify({ options });
    kunciData = JSON.stringify({ correctIndex });
  } else if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    const options =
      Array.isArray(item.options) && item.options.length >= 2
        ? item.options
        : ['Pernyataan 1', 'Pernyataan 2', 'Pernyataan 3', 'Pernyataan 4'];
    const correctIndices =
      Array.isArray(item.correctIndices) && item.correctIndices.length > 0
        ? item.correctIndices.filter(
            (n) => typeof n === 'number' && n >= 0 && n < options.length
          )
        : [0, 1];
    opsiData = JSON.stringify({ options });
    kunciData = JSON.stringify({
      correctIndices: correctIndices.length > 0 ? correctIndices : [0],
    });
  } else if (tipe === 'BENAR_SALAH') {
    const statements =
      Array.isArray(item.statements) && item.statements.length > 0
        ? item.statements
        : ['Pernyataan pertama', 'Pernyataan kedua'];
    const answers = statements.map((_, idx) => {
      const val = String(item.statementAnswers?.[idx] ?? 'Benar').toLowerCase();
      return val.includes('salah') ? 'Salah' : 'Benar';
    });
    opsiData = JSON.stringify({ statements });
    kunciData = JSON.stringify({ answers });
  } else if (tipe === 'MENJODOHKAN') {
    const left =
      Array.isArray(item.leftItems) && item.leftItems.length > 0
        ? item.leftItems
        : ['Bagian A', 'Bagian B'];
    const right =
      Array.isArray(item.rightItems) && item.rightItems.length >= left.length
        ? item.rightItems
        : [...left.map((_, i) => `Pasangan ${i + 1}`)];
    const pairs = left.map((_, idx) => {
      const p = item.matchingPairs?.[idx];
      return typeof p === 'number' && p >= 0 && p < right.length
        ? p
        : idx % right.length;
    });
    opsiData = JSON.stringify({ left, right });
    kunciData = JSON.stringify({ pairs });
  } else if (tipe === 'ISIAN_SINGKAT') {
    const acceptedAnswers =
      Array.isArray(item.acceptedAnswers) && item.acceptedAnswers.length > 0
        ? item.acceptedAnswers.map((s) => String(s).trim()).filter(Boolean)
        : ['Jawaban'];
    opsiData = JSON.stringify({ hint: 'Tulis jawaban singkat dengan tepat' });
    kunciData = JSON.stringify({ acceptedAnswers });
  } else {
    opsiData = JSON.stringify({ guide: 'Jelaskan jawabanmu dengan kalimat yang jelas' });
    kunciData = JSON.stringify({
      rubric: item.rubric || 'Sesuai pemahaman konsep dasar kelas 4 SD.',
    });
  }

  return {
    no: index + 1,
    tipe,
    pertanyaan: String(item.pertanyaan || '').trim(),
    opsiData,
    kunciData,
    bobot,
  };
}

const QUESTION_RESPONSE_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      tipe: {
        type: Type.STRING,
        description:
          'Salah satu dari: PG, PG_KOMPLEKS, PILIHAN_LEBIH_DARI_SATU, BENAR_SALAH, MENJODOHKAN, ISIAN_SINGKAT, URAIAN',
      },
      pertanyaan: {
        type: Type.STRING,
        description: 'Teks soal lengkap yang jelas dan ramah anak kelas 4 SD (usia 9-10 tahun).',
      },
      bobot: {
        type: Type.NUMBER,
        description: 'Bobot skor soal (misal 5 untuk objektif, 10 untuk uraian).',
      },
      options: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Daftar 4 opsi untuk PG, PG_KOMPLEKS, atau PILIHAN_LEBIH_DARI_SATU.',
      },
      correctIndex: {
        type: Type.INTEGER,
        description: 'Indeks jawaban benar (0-3) khusus tipe PG.',
      },
      correctIndices: {
        type: Type.ARRAY,
        items: { type: Type.INTEGER },
        description: 'Daftar indeks jawaban benar khusus PG_KOMPLEKS dan PILIHAN_LEBIH_DARI_SATU.',
      },
      statements: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Daftar 2-4 pernyataan khusus tipe BENAR_SALAH.',
      },
      statementAnswers: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Jawaban tiap pernyataan ("Benar" atau "Salah") khusus tipe BENAR_SALAH.',
      },
      leftItems: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Daftar premis sebelah kiri khusus tipe MENJODOHKAN.',
      },
      rightItems: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'Daftar pilihan pasangan sebelah kanan (boleh lebih banyak sebagai pengecoh) khusus tipe MENJODOHKAN.',
      },
      matchingPairs: {
        type: Type.ARRAY,
        items: { type: Type.INTEGER },
        description: 'Indeks pada rightItems yang cocok untuk tiap item di leftItems.',
      },
      acceptedAnswers: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Daftar variasi jawaban benar singkat khusus tipe ISIAN_SINGKAT.',
      },
      rubric: {
        type: Type.STRING,
        description: 'Pedoman penskoran / kunci uraian singkat khusus tipe URAIAN.',
      },
    },
    required: ['tipe', 'pertanyaan', 'bobot'],
  },
};

const app = express();
app.use(express.json({ limit: '25mb' }));

app.post('/api/gemini/generate-questions', async (req: Request, res: Response) => {
  try {
    const { subject, topic, count, questionTypes, customInstructions } = (req.body ?? {}) as {
      subject?: string;
      topic?: string;
      count?: number;
      questionTypes?: string[];
      customInstructions?: string;
    };

    if (!subject || !topic) {
      res.status(400).json({ error: 'Mata pelajaran dan topik wajib diisi.' });
      return;
    }

    const ai = getAiClient(req);
    const safeCount = Math.min(Math.max(Number(count) || 5, 1), 20);
    const selectedTypes =
      Array.isArray(questionTypes) && questionTypes.length > 0 ? questionTypes : ['PG'];

    const prompt = `Buatlah ${safeCount} soal Ujian Semester Ganjil untuk siswa Kelas 4 SD (usia 9-10 tahun) sesuai Kurikulum Merdeka & standar AKM Indonesia.

Mata Pelajaran: ${subject}
Topik / Materi: ${topic}
Bentuk Soal yang WAJIB digunakan (distribusikan secara proporsional): ${selectedTypes.join(', ')}
${customInstructions ? `Catatan Tambahan Guru: ${customInstructions}` : ''}

Aturan Penting per Tipe Soal:
1. PG: Wajib isi "options" (tepat 4 pilihan tanpa prefix A/B/C/D) dan "correctIndex" (0-3).
2. PG_KOMPLEKS atau PILIHAN_LEBIH_DARI_SATU: Wajib isi "options" (4-5 pilihan) dan "correctIndices" (minimal 2 indeks benar).
3. BENAR_SALAH: Wajib isi "statements" (3 pernyataan) dan "statementAnswers" (array berisi tepat "Benar" atau "Salah" sesuai panjang statements).
4. MENJODOHKAN: Wajib isi "leftItems" (3-4 premis), "rightItems" (3-5 pilihan pasangan), dan "matchingPairs" (indeks pada rightItems untuk masing-masing leftItems).
5. ISIAN_SINGKAT: Pertanyaan mengarah ke 1 jawaban pasti/angka/kata kunci. Isi "acceptedAnswers" (minimal 1 variasi jawaban benar).
6. URAIAN: Pertanyaan HOTS ramah anak kelas 4 SD. Isi "rubric" sebagai pedoman koreksi guru.

Gunakan bahasa Indonesia yang baku, santun, jelas, dan mudah dipahami anak kelas 4 SD.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: QUESTION_RESPONSE_SCHEMA,
      },
    });

    const rawText = (response.text ?? '[]').trim();
    const parsed = JSON.parse(rawText) as GeneratedQuestionSchemaItem[];
    const formatted = Array.isArray(parsed)
      ? parsed.map((item, idx) => normalizeToRawQuestion(item, idx))
      : [];

    res.json({ questions: formatted });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Gagal menghasilkan soal dengan Gemini AI.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/gemini/extract-pdf', async (req: Request, res: Response) => {
  try {
    const { pdfBase64, mimeType, defaultSubject, targetTypes } = (req.body ?? {}) as {
      pdfBase64?: string;
      mimeType?: string;
      defaultSubject?: string;
      targetTypes?: string[];
    };

    if (!pdfBase64) {
      res.status(400).json({ error: 'File PDF tidak ditemukan dalam permintaan.' });
      return;
    }

    const ai = getAiClient(req);
    const allowedTypesText =
      Array.isArray(targetTypes) && targetTypes.length > 0
        ? targetTypes.join(', ')
        : 'PG, PG_KOMPLEKS, PILIHAN_LEBIH_DARI_SATU, BENAR_SALAH, MENJODOHKAN, ISIAN_SINGKAT, URAIAN';

    const prompt = `Ekstrak seluruh soal yang terdapat pada dokumen PDF ujian Kelas 4 SD ini (Mata Pelajaran: ${
      defaultSubject || 'Umum'
    }) menjadi format JSON terstruktur.
Petakan masing-masing soal ke salah satu tipe berikut: ${allowedTypesText}.

Aturan Ekstraksi:
- Pertahankan teks pertanyaan asli secara lengkap dan rapi (hapus nomor urut di awal pertanyaan jika ada).
- Untuk PG: ekstrak 4 opsi jawaban ke "options" (tanpa huruf A/B/C/D di depan opsi) dan tentukan "correctIndex" (0-3). Jika kunci jawaban tidak tertulis eksplisit di PDF, tentukan jawaban yang paling tepat secara akademis untuk kelas 4 SD.
- Untuk PG_KOMPLEKS / PILIHAN_LEBIH_DARI_SATU: ekstrak opsi ke "options" dan indeks jawaban benar ke "correctIndices".
- Untuk BENAR_SALAH: ekstrak daftar pernyataan ke "statements" dan jawaban ("Benar"/"Salah") ke "statementAnswers".
- Untuk MENJODOHKAN: ekstrak sisi kiri ke "leftItems", sisi kanan ke "rightItems", dan indeks pasangan ke "matchingPairs".
- Untuk ISIAN_SINGKAT: isi "acceptedAnswers".
- Untuk URAIAN: isi "rubric" sebagai acuan jawaban guru.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || 'application/pdf',
              data: pdfBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: QUESTION_RESPONSE_SCHEMA,
      },
    });

    const rawText = (response.text ?? '[]').trim();
    const parsed = JSON.parse(rawText) as GeneratedQuestionSchemaItem[];
    const formatted = Array.isArray(parsed)
      ? parsed.map((item, idx) => normalizeToRawQuestion(item, idx))
      : [];

    res.json({ questions: formatted });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Gagal mengekstrak soal dari file PDF.';
    res.status(400).json({ error: message });
  }
});

async function setupFrontendAndListen() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd && !process.env.VERCEL) {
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

  if (!process.env.VERCEL) {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server CBT Kelas 4 SD berjalan di http://0.0.0.0:${PORT}`);
    });
  }
}

setupFrontendAndListen();

export default app;
