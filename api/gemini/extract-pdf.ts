/// <reference types="node" />
import { GoogleGenAI, Type } from '@google/genai';

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: {
    pdfBase64?: string;
    mimeType?: string;
    defaultSubject?: string;
    targetTypes?: string[];
  };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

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
      tipe: { type: Type.STRING },
      pertanyaan: { type: Type.STRING },
      bobot: { type: Type.NUMBER },
      options: { type: Type.ARRAY, items: { type: Type.STRING } },
      correctIndex: { type: Type.INTEGER },
      correctIndices: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      statements: { type: Type.ARRAY, items: { type: Type.STRING } },
      statementAnswers: { type: Type.ARRAY, items: { type: Type.STRING } },
      leftItems: { type: Type.ARRAY, items: { type: Type.STRING } },
      rightItems: { type: Type.ARRAY, items: { type: Type.STRING } },
      matchingPairs: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      acceptedAnswers: { type: Type.ARRAY, items: { type: Type.STRING } },
      rubric: { type: Type.STRING },
    },
    required: ['tipe', 'pertanyaan', 'bobot'],
  },
};

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const rawHeader = req.headers['x-gemini-api-key'];
    const headerKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const apiKey = headerKey?.trim() || process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      res.status(400).json({
        error:
          'Gemini API Key belum diisi. Silakan masukkan Gemini API Key Anda di kolom pengaturan BYOK atau konfigurasi server.',
      });
      return;
    }

    const { pdfBase64, mimeType, defaultSubject, targetTypes } = req.body ?? {};
    if (!pdfBase64) {
      res.status(400).json({ error: 'File PDF tidak ditemukan dalam permintaan.' });
      return;
    }

    const ai = new GoogleGenAI({ apiKey });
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
    const questions = Array.isArray(parsed)
      ? parsed.map((item, idx) => normalizeToRawQuestion(item, idx))
      : [];

    res.status(200).json({ questions });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Gagal mengekstrak soal dari file PDF.';
    res.status(400).json({ error: message });
  }
}
