import type {
  ParsedQuestionKunci,
  ParsedQuestionOpsi,
  QuestionType,
  RawQuestion,
} from '../types';

export function normalizeQuestionType(rawTipe: string): QuestionType {
  const upper = String(rawTipe || 'PG')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/\//g, '_');

  if (upper === 'PG' || upper === 'PILIHAN_GANDA') return 'PG';
  if (upper === 'PG_KOMPLEKS' || upper === 'PILIHAN_GANDA_KOMPLEKS') return 'PG_KOMPLEKS';
  if (upper === 'PILIHAN_LEBIH_DARI_SATU' || upper === 'MULTI_SELECT') {
    return 'PILIHAN_LEBIH_DARI_SATU';
  }
  if (upper === 'BENAR_SALAH' || upper === 'BS') return 'BENAR_SALAH';
  if (upper === 'MENJODOHKAN' || upper === 'MATCHING') return 'MENJODOHKAN';
  if (upper === 'ISIAN_SINGKAT' || upper === 'ISIAN') return 'ISIAN_SINGKAT';
  if (upper === 'URAIAN' || upper === 'ESAI' || upper === 'ESSAY') return 'URAIAN';
  return 'PG';
}

function safeJsonParse(str: unknown): unknown {
  if (typeof str !== 'string') return str;
  const trimmed = str.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed;
  }
}

function letterToIndex(val: unknown): number | null {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (typeof val === 'string') {
    const clean = val.trim().toUpperCase();
    if (/^\d+$/.test(clean)) return parseInt(clean, 10);
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const idx = letters.indexOf(clean);
    if (idx !== -1) return idx;
  }
  return null;
}

export function parseQuestionOpsi(question: Pick<RawQuestion, 'tipe' | 'opsiData'>): ParsedQuestionOpsi {
  const tipe = normalizeQuestionType(question.tipe);
  const parsed = safeJsonParse(question.opsiData);

  if (tipe === 'PG' || tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    if (Array.isArray(parsed)) {
      return { options: parsed.map((item) => String(item ?? '')) };
    }
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { options?: unknown[] }).options)) {
      return {
        options: ((parsed as { options: unknown[] }).options).map((item) => String(item ?? '')),
      };
    }
    return { options: ['', '', '', ''] };
  }

  if (tipe === 'BENAR_SALAH') {
    if (Array.isArray(parsed)) {
      return { statements: parsed.map((item) => String(item ?? '')) };
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { statements?: unknown[] }).statements)
    ) {
      return {
        statements: ((parsed as { statements: unknown[] }).statements).map((item) =>
          String(item ?? '')
        ),
      };
    }
    return { statements: ['', ''] };
  }

  if (tipe === 'MENJODOHKAN') {
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as { left?: unknown[]; right?: unknown[] };
      return {
        left: Array.isArray(obj.left) ? obj.left.map((item) => String(item ?? '')) : ['', ''],
        right: Array.isArray(obj.right) ? obj.right.map((item) => String(item ?? '')) : ['', ''],
      };
    }
    return { left: ['', ''], right: ['', ''] };
  }

  if (tipe === 'ISIAN_SINGKAT') {
    if (parsed && typeof parsed === 'object' && 'hint' in parsed) {
      return { hint: String((parsed as { hint?: unknown }).hint ?? '') };
    }
    return { hint: typeof parsed === 'string' ? parsed : '' };
  }

  if (parsed && typeof parsed === 'object' && 'guide' in parsed) {
    return { guide: String((parsed as { guide?: unknown }).guide ?? '') };
  }
  return { guide: typeof parsed === 'string' ? parsed : '' };
}

export function parseQuestionKunci(question: Pick<RawQuestion, 'tipe' | 'kunciData'>): ParsedQuestionKunci {
  const tipe = normalizeQuestionType(question.tipe);
  const parsed = safeJsonParse(question.kunciData);

  if (tipe === 'PG') {
    if (parsed && typeof parsed === 'object' && 'correctIndex' in parsed) {
      return { correctIndex: Number((parsed as { correctIndex: unknown }).correctIndex) || 0 };
    }
    const idx = letterToIndex(parsed);
    return { correctIndex: idx ?? 0 };
  }

  if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { correctIndices?: unknown[] }).correctIndices)
    ) {
      return {
        correctIndices: ((parsed as { correctIndices: unknown[] }).correctIndices)
          .map((v) => letterToIndex(v))
          .filter((v): v is number => v !== null),
      };
    }
    if (Array.isArray(parsed)) {
      return {
        correctIndices: parsed
          .map((v) => letterToIndex(v))
          .filter((v): v is number => v !== null),
      };
    }
    if (typeof parsed === 'string') {
      return {
        correctIndices: parsed
          .split(',')
          .map((v) => letterToIndex(v))
          .filter((v): v is number => v !== null),
      };
    }
    return { correctIndices: [0] };
  }

  if (tipe === 'BENAR_SALAH') {
    const normalizeBS = (v: unknown): 'Benar' | 'Salah' => {
      const s = String(v ?? '').trim().toLowerCase();
      return s === 'salah' || s === 's' || s === 'false' || s === '0' ? 'Salah' : 'Benar';
    };
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { answers?: unknown[] }).answers)
    ) {
      return {
        answers: ((parsed as { answers: unknown[] }).answers).map(normalizeBS),
      };
    }
    if (Array.isArray(parsed)) {
      return { answers: parsed.map(normalizeBS) };
    }
    return { answers: ['Benar', 'Salah'] };
  }

  if (tipe === 'MENJODOHKAN') {
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { pairs?: unknown[] }).pairs)) {
      return {
        pairs: ((parsed as { pairs: unknown[] }).pairs).map((v) =>
          v === null || v === undefined ? null : Number(v)
        ),
      };
    }
    if (Array.isArray(parsed)) {
      return { pairs: parsed.map((v) => (v === null ? null : Number(v))) };
    }
    return { pairs: [0, 1] };
  }

  if (tipe === 'ISIAN_SINGKAT') {
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { acceptedAnswers?: unknown[] }).acceptedAnswers)
    ) {
      return {
        acceptedAnswers: ((parsed as { acceptedAnswers: unknown[] }).acceptedAnswers)
          .map((v) => String(v ?? '').trim())
          .filter(Boolean),
      };
    }
    if (Array.isArray(parsed)) {
      return {
        acceptedAnswers: parsed.map((v) => String(v ?? '').trim()).filter(Boolean),
      };
    }
    if (typeof parsed === 'string') {
      return {
        acceptedAnswers: parsed
          .split('|')
          .map((v) => v.trim())
          .filter(Boolean),
      };
    }
    return { acceptedAnswers: [''] };
  }

  if (parsed && typeof parsed === 'object' && 'rubric' in parsed) {
    return { rubric: String((parsed as { rubric?: unknown }).rubric ?? '') };
  }
  return { rubric: typeof parsed === 'string' ? parsed : '' };
}

export function serializeQuestionOpsi(tipe: QuestionType, opsi: ParsedQuestionOpsi): string {
  if (tipe === 'PG' || tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    return JSON.stringify({ options: opsi.options ?? ['', '', '', ''] });
  }
  if (tipe === 'BENAR_SALAH') {
    return JSON.stringify({ statements: opsi.statements ?? ['', ''] });
  }
  if (tipe === 'MENJODOHKAN') {
    return JSON.stringify({ left: opsi.left ?? ['', ''], right: opsi.right ?? ['', ''] });
  }
  if (tipe === 'ISIAN_SINGKAT') {
    return JSON.stringify({ hint: opsi.hint ?? '' });
  }
  return JSON.stringify({ guide: opsi.guide ?? '' });
}

export function serializeQuestionKunci(tipe: QuestionType, kunci: ParsedQuestionKunci): string {
  if (tipe === 'PG') {
    return JSON.stringify({ correctIndex: kunci.correctIndex ?? 0 });
  }
  if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
    return JSON.stringify({ correctIndices: kunci.correctIndices ?? [0] });
  }
  if (tipe === 'BENAR_SALAH') {
    return JSON.stringify({ answers: kunci.answers ?? ['Benar', 'Salah'] });
  }
  if (tipe === 'MENJODOHKAN') {
    return JSON.stringify({ pairs: kunci.pairs ?? [0, 1] });
  }
  if (tipe === 'ISIAN_SINGKAT') {
    return JSON.stringify({ acceptedAnswers: kunci.acceptedAnswers ?? [''] });
  }
  return JSON.stringify({ rubric: kunci.rubric ?? '' });
}
