export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbw1fbjvBhmWhv508xjl-LVdJv1vf--UhHeVc4KIYQ0pAqkVXp3Ixw8oUGLrfCl5wEtNVg/exec';

export type QuestionType =
  | 'PG'
  | 'PG_KOMPLEKS'
  | 'PILIHAN_LEBIH_DARI_SATU'
  | 'BENAR_SALAH'
  | 'MENJODOHKAN'
  | 'ISIAN_SINGKAT'
  | 'URAIAN';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  PG: 'Pilihan Ganda',
  PG_KOMPLEKS: 'Pilihan Ganda Kompleks',
  PILIHAN_LEBIH_DARI_SATU: 'Pilihan Lebih dari Satu',
  BENAR_SALAH: 'Benar / Salah',
  MENJODOHKAN: 'Menjodohkan',
  ISIAN_SINGKAT: 'Isian Singkat',
  URAIAN: 'Uraian / Esai',
};

export interface ExamSettings {
  Judul_Ujian: string;
  Mata_Pelajaran: string;
  Token_Ujian: string;
  Durasi_Menit: number;
  Acak_Soal: 'YA' | 'TIDAK' | string;
  Status_Ujian: 'AKTIF' | 'DITUTUP' | string;
  PIN_Guru: string;
}

export interface Student {
  id: string;
  nama: string;
  kelas: string;
}

export interface RawQuestion {
  no: number;
  tipe: QuestionType | string;
  pertanyaan: string;
  opsiData: string;
  kunciData: string;
  bobot: number;
}

export interface ParsedQuestionOpsi {
  options?: string[]; // PG, PG_KOMPLEKS, PILIHAN_LEBIH_DARI_SATU
  statements?: string[]; // BENAR_SALAH
  left?: string[]; // MENJODOHKAN
  right?: string[]; // MENJODOHKAN
  hint?: string; // ISIAN_SINGKAT
  guide?: string; // URAIAN
}

export interface ParsedQuestionKunci {
  correctIndex?: number; // PG
  correctIndices?: number[]; // PG_KOMPLEKS, PILIHAN_LEBIH_DARI_SATU
  answers?: ('Benar' | 'Salah')[]; // BENAR_SALAH
  pairs?: (number | null)[]; // MENJODOHKAN (index in right array for each left item)
  acceptedAnswers?: string[]; // ISIAN_SINGKAT
  rubric?: string; // URAIAN
}

export interface ExamResult {
  rowIndex?: number;
  waktu: string;
  id: string;
  nama: string;
  kelas: string;
  mapel: string;
  skorOtomatis: number;
  nilaiAkhir: number;
  statusKoreksi: string;
  jumlahBenar?: number;
  jumlahSalah?: number;
  jawabanPerSoal?: string[] | string;
  detailJawaban: string;
}

export interface AllDataResponse {
  status: string;
  message?: string;
  settings: ExamSettings;
  students: Student[];
  questions: RawQuestion[];
  results: ExamResult[];
}

export type StudentAnswerValue =
  | number // PG: selected option index
  | number[] // PG_KOMPLEKS / PILIHAN_LEBIH_DARI_SATU: selected indices
  | ('Benar' | 'Salah' | '')[] // BENAR_SALAH
  | (number | null)[] // MENJODOHKAN: chosen right index per left item
  | string; // ISIAN_SINGKAT / URAIAN

export interface QuestionBreakdown {
  no: number;
  tipe: QuestionType;
  pertanyaan: string;
  studentAnswer: StudentAnswerValue | null;
  earnedBobot: number;
  maxBobot: number;
  manualScore?: number;
}

export interface DetailedSubmissionPayload {
  summary: {
    rawObjektifEarned: number;
    rawObjektifMax: number;
    rawUraianMax: number;
    totalBobot: number;
    uraianEarned: number;
  };
  items: QuestionBreakdown[];
}

export interface LocalExamProgress {
  studentId: string;
  mapel: string;
  startedAt: number;
  questionOrder: number[];
  answers: Record<number, StudentAnswerValue>;
  raguRagu: Record<number, boolean>;
  currentIndex: number;
}
