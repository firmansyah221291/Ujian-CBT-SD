import {
  DEFAULT_GAS_URL,
  type AllDataResponse,
  type ExamSettings,
  type RawQuestion,
  type Student,
} from '../types';

const STORAGE_URL_KEY = 'cbt_gas_server_url';

export function getGasServerUrl(): string {
  const saved = localStorage.getItem(STORAGE_URL_KEY);
  return saved && saved.trim() ? saved.trim() : DEFAULT_GAS_URL;
}

export function setGasServerUrl(url: string): void {
  const trimmed = url.trim();
  if (!trimmed) {
    localStorage.setItem(STORAGE_URL_KEY, DEFAULT_GAS_URL);
  } else {
    localStorage.setItem(STORAGE_URL_KEY, trimmed);
  }
}

export function resetGasServerUrl(): string {
  localStorage.setItem(STORAGE_URL_KEY, DEFAULT_GAS_URL);
  return DEFAULT_GAS_URL;
}

async function gasPost<T = { status: string; message?: string }>(
  payload: Record<string, unknown>,
  serverUrl?: string
): Promise<T> {
  const targetUrl = serverUrl || getGasServerUrl();
  const response = await fetch(targetUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Server merespons dengan status HTTP ${response.status}`);
  }

  const text = await response.text();
  try {
    const data = JSON.parse(text) as T & { status?: string; message?: string };
    if (data && typeof data === 'object' && data.status === 'error') {
      throw new Error(data.message || 'Terjadi kesalahan pada Google Apps Script');
    }
    return data;
  } catch (err) {
    if (err instanceof Error && err.message !== 'Unexpected end of JSON input') {
      if (!text.trim().startsWith('{') && !text.trim().startsWith('[')) {
        throw new Error('Respons server bukan format JSON yang valid. Pastikan Web App di-deploy untuk "Anyone".');
      }
      throw err;
    }
    throw new Error('Gagal membaca respons JSON dari Google Apps Script.');
  }
}

export async function fetchAllData(serverUrl?: string): Promise<AllDataResponse> {
  const base = serverUrl || getGasServerUrl();
  const separator = base.includes('?') ? '&' : '?';
  const url = `${base}${separator}action=getAllData&_t=${Date.now()}`;

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Gagal menghubungi server Spreadsheet (HTTP ${response.status})`);
  }

  const text = await response.text();
  let parsed: AllDataResponse;
  try {
    parsed = JSON.parse(text) as AllDataResponse;
  } catch {
    throw new Error(
      'Respons dari link Google Apps Script tidak valid. Periksa kembali URL Web App Anda.'
    );
  }

  if (parsed.status === 'error') {
    throw new Error(parsed.message || 'Terjadi kesalahan pada server Spreadsheet.');
  }

  return {
    status: parsed.status || 'success',
    settings: {
      Judul_Ujian: parsed.settings?.Judul_Ujian || 'Ujian Semester Ganjil Kelas 4 SD',
      Mata_Pelajaran: parsed.settings?.Mata_Pelajaran || 'Matematika',
      Token_Ujian: parsed.settings?.Token_Ujian || 'SD42026',
      Durasi_Menit: Number(parsed.settings?.Durasi_Menit) || 60,
      Acak_Soal: parsed.settings?.Acak_Soal || 'TIDAK',
      Status_Ujian: parsed.settings?.Status_Ujian || 'AKTIF',
      PIN_Guru: String(parsed.settings?.PIN_Guru || '123456'),
    },
    students: Array.isArray(parsed.students)
      ? parsed.students.map((s) => ({
          id: String(s.id ?? '').trim(),
          nama: String(s.nama ?? '').trim(),
          kelas: String(s.kelas ?? '').trim(),
        }))
      : [],
    questions: Array.isArray(parsed.questions)
      ? parsed.questions.map((q, idx) => ({
          no: Number(q.no) || idx + 1,
          tipe: String(q.tipe || 'PG'),
          pertanyaan: String(q.pertanyaan || ''),
          opsiData: typeof q.opsiData === 'string' ? q.opsiData : JSON.stringify(q.opsiData ?? {}),
          kunciData: typeof q.kunciData === 'string' ? q.kunciData : JSON.stringify(q.kunciData ?? {}),
          bobot: Number(q.bobot) || 1,
        }))
      : [],
    results: Array.isArray(parsed.results)
      ? parsed.results.map((r) => ({
          rowIndex: r.rowIndex !== undefined ? Number(r.rowIndex) : undefined,
          waktu: String(r.waktu ?? ''),
          id: String(r.id ?? ''),
          nama: String(r.nama ?? ''),
          kelas: String(r.kelas ?? ''),
          mapel: String(r.mapel ?? ''),
          skorOtomatis: Number(r.skorOtomatis) || 0,
          nilaiAkhir: Number(r.nilaiAkhir) || 0,
          statusKoreksi: String(r.statusKoreksi ?? 'Selesai'),
          jumlahBenar:
            r.jumlahBenar !== undefined ? Number(r.jumlahBenar) : undefined,
          jumlahSalah:
            r.jumlahSalah !== undefined ? Number(r.jumlahSalah) : undefined,
          jawabanPerSoal: r.jawabanPerSoal,
          detailJawaban:
            typeof r.detailJawaban === 'string'
              ? r.detailJawaban
              : JSON.stringify(r.detailJawaban ?? ''),
        }))
      : [],
  };
}

export async function saveSettings(data: ExamSettings) {
  return gasPost({
    action: 'saveSettings',
    data,
  });
}

export async function saveQuestions(
  questions: RawQuestion[],
  mode: 'replace' | 'append' = 'replace'
) {
  return gasPost({
    action: 'saveQuestions',
    questions,
    mode,
  });
}

export async function saveStudents(students: Student[]) {
  return gasPost({
    action: 'saveStudents',
    students,
  });
}

export async function updateManualScore(
  rowIndex: number,
  nilaiAkhir: number,
  statusKoreksi: string
) {
  return gasPost({
    action: 'updateManualScore',
    rowIndex,
    nilaiAkhir,
    statusKoreksi,
  });
}

export interface SubmitExamData {
  id: string;
  nama: string;
  kelas: string;
  mapel: string;
  skorOtomatis: number;
  nilaiAkhir: number;
  statusKoreksi: string;
  jumlahBenar: number;
  jumlahSalah: number;
  jawabanPerSoal: string[];
  detailJawaban: string;
}

export async function submitExamWithRetry(
  data: SubmitExamData,
  onAttempt?: (attempt: number, maxAttempts: number) => void
) {
  const maxAttempts = 3;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    onAttempt?.(attempt, maxAttempts);
    try {
      const result = await gasPost({
        action: 'submitExam',
        data,
      });
      return result;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Gagal mengirim jawaban');
      if (attempt < maxAttempts) {
        const jitter = Math.floor(Math.random() * 600);
        const delayMs = attempt * 1100 + jitter;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError ?? new Error('Gagal mengirim jawaban setelah 3 kali percobaan.');
}
