import type {
  DetailedSubmissionPayload,
  QuestionBreakdown,
  RawQuestion,
  StudentAnswerValue,
} from '../types';
import { normalizeQuestionType, parseQuestionKunci, parseQuestionOpsi } from './questionParser';

function normalizeShortText(val: string): string {
  return val.trim().replace(/\s+/g, ' ').toLowerCase();
}

function indexToLetter(idx: number): string {
  if (idx < 0 || Number.isNaN(idx)) return '';
  return String.fromCharCode(65 + idx);
}

function letterToIndex(val: string): number {
  const clean = val.trim().toUpperCase();
  if (/^[A-Z]$/.test(clean)) {
    return clean.charCodeAt(0) - 65;
  }
  if (/^\d+$/.test(clean)) {
    return parseInt(clean, 10);
  }
  return -1;
}

export function isQuestionAnswered(
  question: RawQuestion,
  answer: StudentAnswerValue | undefined
): boolean {
  if (answer === undefined || answer === null) return false;
  const tipe = normalizeQuestionType(question.tipe);

  if (tipe === 'PG') {
    return typeof answer === 'number' && answer >= 0;
  }
  if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    return Array.isArray(answer) && answer.length > 0;
  }
  if (tipe === 'BENAR_SALAH') {
    const opsi = parseQuestionOpsi(question);
    const total = opsi.statements?.length ?? 0;
    return (
      Array.isArray(answer) &&
      total > 0 &&
      answer.length >= total &&
      answer.slice(0, total).every((item) => item === 'Benar' || item === 'Salah')
    );
  }
  if (tipe === 'MENJODOHKAN') {
    const opsi = parseQuestionOpsi(question);
    const total = opsi.left?.length ?? 0;
    return (
      Array.isArray(answer) &&
      total > 0 &&
      answer.length >= total &&
      answer.slice(0, total).every((item) => typeof item === 'number' && item >= 0)
    );
  }
  if (tipe === 'ISIAN_SINGKAT' || tipe === 'URAIAN') {
    return typeof answer === 'string' && answer.trim().length > 0;
  }
  return false;
}

function formatAnswerSummaryText(
  question: RawQuestion,
  answer: StudentAnswerValue | null
): string {
  const tipe = normalizeQuestionType(question.tipe);
  const opsi = parseQuestionOpsi(question);

  if (answer === null || answer === undefined) return '';

  if (tipe === 'PG') {
    return typeof answer === 'number' && answer >= 0 ? indexToLetter(answer) : '';
  }

  if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    if (!Array.isArray(answer) || answer.length === 0) return '';
    return (answer as number[])
      .filter((i) => typeof i === 'number' && i >= 0)
      .sort((a, b) => a - b)
      .map(indexToLetter)
      .join(', ');
  }

  if (tipe === 'BENAR_SALAH') {
    const total = opsi.statements?.length ?? (Array.isArray(answer) ? answer.length : 0);
    if (!Array.isArray(answer) || total === 0) return '';
    const parts: string[] = [];
    for (let i = 0; i < total; i++) {
      const val = answer[i];
      parts.push(`${i + 1}: ${val || '-'}`);
    }
    return parts.join(' | ');
  }

  if (tipe === 'MENJODOHKAN') {
    const total = opsi.left?.length ?? (Array.isArray(answer) ? answer.length : 0);
    if (!Array.isArray(answer) || total === 0) return '';
    const parts: string[] = [];
    for (let i = 0; i < total; i++) {
      const val = answer[i];
      const letter = typeof val === 'number' && val >= 0 ? indexToLetter(val) : '-';
      parts.push(`${i + 1}: ${letter}`);
    }
    return parts.join(' | ');
  }

  return typeof answer === 'string' ? answer.trim() : '';
}

function formatDetailMapValue(
  question: RawQuestion,
  answer: StudentAnswerValue | null
): string | string[] {
  const tipe = normalizeQuestionType(question.tipe);
  const opsi = parseQuestionOpsi(question);

  if (answer === null || answer === undefined) {
    if (
      tipe === 'PG_KOMPLEKS' ||
      tipe === 'PILIHAN_LEBIH_DARI_SATU' ||
      tipe === 'BENAR_SALAH' ||
      tipe === 'MENJODOHKAN'
    ) {
      return [];
    }
    return '';
  }

  if (tipe === 'PG') {
    return typeof answer === 'number' && answer >= 0 ? indexToLetter(answer) : '';
  }

  if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    if (!Array.isArray(answer)) return [];
    return (answer as number[])
      .filter((i) => typeof i === 'number' && i >= 0)
      .sort((a, b) => a - b)
      .map(indexToLetter);
  }

  if (tipe === 'BENAR_SALAH') {
    const total = opsi.statements?.length ?? (Array.isArray(answer) ? answer.length : 0);
    if (!Array.isArray(answer)) return [];
    const list: string[] = [];
    for (let i = 0; i < total; i++) {
      list.push(String(answer[i] || '-'));
    }
    return list;
  }

  if (tipe === 'MENJODOHKAN') {
    const total = opsi.left?.length ?? (Array.isArray(answer) ? answer.length : 0);
    if (!Array.isArray(answer)) return [];
    const list: string[] = [];
    for (let i = 0; i < total; i++) {
      const val = answer[i];
      list.push(typeof val === 'number' && val >= 0 ? indexToLetter(val) : '-');
    }
    return list;
  }

  return typeof answer === 'string' ? answer.trim() : '';
}

export function gradeStudentExam(
  questions: RawQuestion[],
  answers: Record<number, StudentAnswerValue>
): {
  skorOtomatis: number;
  nilaiAkhir: number;
  statusKoreksi: 'Selesai' | 'Menunggu Koreksi Uraian';
  hasUraian: boolean;
  jumlahBenar: number;
  jumlahSalah: number;
  jawabanPerSoal: string[];
  detailJawabanMap: Record<string, string | string[]>;
  detailPayload: DetailedSubmissionPayload;
} {
  let rawObjektifEarned = 0;
  let rawObjektifMax = 0;
  let rawUraianMax = 0;
  let hasUraian = false;
  let jumlahBenar = 0;
  let jumlahSalah = 0;

  const sortedQuestions = [...questions].sort((a, b) => a.no - b.no);
  const jawabanPerSoal: string[] = [];
  const detailJawabanMap: Record<string, string | string[]> = {};

  const items: QuestionBreakdown[] = sortedQuestions.map((q) => {
    const tipe = normalizeQuestionType(q.tipe);
    const bobot = Number(q.bobot) > 0 ? Number(q.bobot) : 1;
    const studentAnswer = answers[q.no] ?? null;
    const kunci = parseQuestionKunci(q);
    const opsi = parseQuestionOpsi(q);

    jawabanPerSoal.push(formatAnswerSummaryText(q, studentAnswer));
    detailJawabanMap[String(q.no)] = formatDetailMapValue(q, studentAnswer);

    if (tipe === 'URAIAN') {
      hasUraian = true;
      rawUraianMax += bobot;
      return {
        no: q.no,
        tipe,
        pertanyaan: q.pertanyaan,
        studentAnswer,
        earnedBobot: 0,
        maxBobot: bobot,
        manualScore: 0,
      };
    }

    rawObjektifMax += bobot;
    let earnedBobot = 0;

    if (tipe === 'PG') {
      if (typeof studentAnswer === 'number' && studentAnswer === kunci.correctIndex) {
        earnedBobot = bobot;
      }
    } else if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
      const correctSet = new Set(kunci.correctIndices ?? []);
      const selected = Array.isArray(studentAnswer) ? (studentAnswer as number[]) : [];
      if (correctSet.size > 0 && selected.length > 0) {
        let rightCount = 0;
        let wrongCount = 0;
        for (const idx of selected) {
          if (correctSet.has(idx)) rightCount += 1;
          else wrongCount += 1;
        }
        const ratio = Math.max(0, (rightCount - wrongCount) / correctSet.size);
        earnedBobot = Math.round(ratio * bobot * 100) / 100;
      }
    } else if (tipe === 'BENAR_SALAH') {
      const targetAnswers = kunci.answers ?? [];
      const totalStatements = opsi.statements?.length ?? targetAnswers.length;
      if (totalStatements > 0 && Array.isArray(studentAnswer)) {
        let matches = 0;
        for (let i = 0; i < totalStatements; i++) {
          if (studentAnswer[i] && studentAnswer[i] === targetAnswers[i]) {
            matches += 1;
          }
        }
        earnedBobot = Math.round((matches / totalStatements) * bobot * 100) / 100;
      }
    } else if (tipe === 'MENJODOHKAN') {
      const targetPairs = kunci.pairs ?? [];
      const totalLeft = opsi.left?.length ?? targetPairs.length;
      if (totalLeft > 0 && Array.isArray(studentAnswer)) {
        let matches = 0;
        for (let i = 0; i < totalLeft; i++) {
          if (
            studentAnswer[i] !== null &&
            studentAnswer[i] !== undefined &&
            Number(studentAnswer[i]) === Number(targetPairs[i])
          ) {
            matches += 1;
          }
        }
        earnedBobot = Math.round((matches / totalLeft) * bobot * 100) / 100;
      }
    } else if (tipe === 'ISIAN_SINGKAT') {
      const accepted = (kunci.acceptedAnswers ?? []).map(normalizeShortText).filter(Boolean);
      if (typeof studentAnswer === 'string' && accepted.length > 0) {
        const normalizedStudent = normalizeShortText(studentAnswer);
        if (accepted.includes(normalizedStudent)) {
          earnedBobot = bobot;
        }
      }
    }

    if (earnedBobot >= bobot) {
      jumlahBenar += 1;
    } else {
      jumlahSalah += 1;
    }

    rawObjektifEarned += earnedBobot;

    return {
      no: q.no,
      tipe,
      pertanyaan: q.pertanyaan,
      studentAnswer,
      earnedBobot,
      maxBobot: bobot,
    };
  });

  const totalBobot = rawObjektifMax + rawUraianMax;
  const skorOtomatis =
    rawObjektifMax > 0
      ? Math.round((rawObjektifEarned / rawObjektifMax) * 100 * 10) / 10
      : 0;

  const nilaiAkhir = hasUraian
    ? totalBobot > 0
      ? Math.round((rawObjektifEarned / totalBobot) * 100 * 10) / 10
      : 0
    : skorOtomatis;

  return {
    skorOtomatis,
    nilaiAkhir,
    statusKoreksi: hasUraian ? 'Menunggu Koreksi Uraian' : 'Selesai',
    hasUraian,
    jumlahBenar,
    jumlahSalah,
    jawabanPerSoal,
    detailJawabanMap,
    detailPayload: {
      summary: {
        rawObjektifEarned: Math.round(rawObjektifEarned * 100) / 100,
        rawObjektifMax,
        rawUraianMax,
        totalBobot,
        uraianEarned: 0,
      },
      items,
    },
  };
}

function mapDetailValueToStudentAnswer(
  question: RawQuestion,
  rawVal: unknown
): StudentAnswerValue | null {
  const tipe = normalizeQuestionType(question.tipe);
  if (rawVal === undefined || rawVal === null) return null;

  if (tipe === 'PG') {
    if (typeof rawVal === 'number') return rawVal;
    if (typeof rawVal === 'string' && rawVal.trim()) {
      const idx = letterToIndex(rawVal);
      return idx >= 0 ? idx : null;
    }
    return null;
  }

  if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    if (Array.isArray(rawVal)) {
      return rawVal
        .map((v) => (typeof v === 'number' ? v : letterToIndex(String(v))))
        .filter((v) => v >= 0);
    }
    if (typeof rawVal === 'string' && rawVal.trim()) {
      return rawVal
        .split(',')
        .map((s) => letterToIndex(s))
        .filter((v) => v >= 0);
    }
    return [];
  }

  if (tipe === 'BENAR_SALAH') {
    if (Array.isArray(rawVal)) {
      return rawVal.map((v) => {
        const s = String(v).trim().toLowerCase();
        if (s === 'benar') return 'Benar';
        if (s === 'salah') return 'Salah';
        return '';
      });
    }
    return [];
  }

  if (tipe === 'MENJODOHKAN') {
    if (Array.isArray(rawVal)) {
      return rawVal.map((v) => {
        if (typeof v === 'number') return v;
        const s = String(v).trim();
        if (!s || s === '-') return null;
        const idx = letterToIndex(s);
        return idx >= 0 ? idx : null;
      });
    }
    return [];
  }

  return typeof rawVal === 'string' ? rawVal : String(rawVal);
}

export function parseDetailJawaban(
  raw: string,
  questions: RawQuestion[] = []
): DetailedSubmissionPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      // Legacy format { summary, items }
      if (Array.isArray((parsed as DetailedSubmissionPayload).items)) {
        return parsed as DetailedSubmissionPayload;
      }

      // New map format { "1": "C", "2": ["A", "C"], ... }
      if (questions.length > 0) {
        const answersMap: Record<number, StudentAnswerValue> = {};
        const sorted = [...questions].sort((a, b) => a.no - b.no);
        for (const q of sorted) {
          const val = (parsed as Record<string, unknown>)[String(q.no)];
          const mapped = mapDetailValueToStudentAnswer(q, val);
          if (mapped !== null) {
            answersMap[q.no] = mapped;
          }
        }
        return gradeStudentExam(sorted, answersMap).detailPayload;
      }
    }
    return null;
  } catch {
    return null;
  }
}
