/// <reference types="node" />
import { GoogleGenAI, Type } from '@google/genai';

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: {
    subject?: string;
    topic?: string;
    count?: number;
    questionTypes?: string[];
    customInstructions?: string;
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

    const { subject, topic, count, questionTypes, customInstructions } = req.body ?? {};
    if (!subject || !topic) {
      res.status(400).json({ error: 'Mata pelajaran dan topik wajib diisi.' });
      return;
    }

    const ai = new GoogleGenAI({ apiKey });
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
    const questions = Array.isArray(parsed)
      ? parsed.map((item, idx) => normalizeToRawQuestion(item, idx))
      : [];

    res.status(200).json({ questions });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Gagal menghasilkan soal dengan Gemini AI.';
    res.status(400).json({ error: message });
  }
}
