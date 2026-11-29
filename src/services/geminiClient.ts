import type { QuestionType, RawQuestion } from '../types';

const TEACHER_GEMINI_KEY_STORAGE = 'cbt_teacher_gemini_key';

export function getTeacherGeminiKey(): string {
  return localStorage.getItem(TEACHER_GEMINI_KEY_STORAGE) || '';
}

export function setTeacherGeminiKey(key: string): void {
  const trimmed = key.trim();
  if (!trimmed) {
    localStorage.removeItem(TEACHER_GEMINI_KEY_STORAGE);
  } else {
    localStorage.setItem(TEACHER_GEMINI_KEY_STORAGE, trimmed);
  }
}

export async function generateQuestionsWithGemini(params: {
  subject: string;
  topic: string;
  count: number;
  questionTypes: QuestionType[];
  customInstructions?: string;
}): Promise<RawQuestion[]> {
  const apiKey = getTeacherGeminiKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['x-gemini-api-key'] = apiKey;
  }

  const response = await fetch('/api/gemini/generate-questions', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  const data = (await response.json()) as { questions?: RawQuestion[]; error?: string };
  if (!response.ok) {
    throw new Error(data.error || 'Gagal menghasilkan soal dengan Gemini AI.');
  }
  return data.questions ?? [];
}

export async function extractQuestionsFromPdfWithGemini(params: {
  pdfBase64: string;
  mimeType: string;
  defaultSubject: string;
  targetTypes: QuestionType[];
}): Promise<RawQuestion[]> {
  const apiKey = getTeacherGeminiKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['x-gemini-api-key'] = apiKey;
  }

  const response = await fetch('/api/gemini/extract-pdf', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  const data = (await response.json()) as { questions?: RawQuestion[]; error?: string };
  if (!response.ok) {
    throw new Error(data.error || 'Gagal mengekstrak soal dari file PDF.');
  }
  return data.questions ?? [];
}
