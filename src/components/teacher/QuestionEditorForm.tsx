import React, { useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import {
  QUESTION_TYPE_LABELS,
  type ParsedQuestionKunci,
  type ParsedQuestionOpsi,
  type QuestionType,
  type RawQuestion,
} from '../../types';
import {
  normalizeQuestionType,
  parseQuestionKunci,
  parseQuestionOpsi,
  serializeQuestionKunci,
  serializeQuestionOpsi,
} from '../../utils/questionParser';

interface QuestionEditorFormProps {
  initialQuestion?: RawQuestion | null;
  nextNumber: number;
  submitLabel: string;
  onSave: (question: RawQuestion) => void;
  onCancel?: () => void;
}

const ALL_TYPES: QuestionType[] = [
  'PG',
  'PG_KOMPLEKS',
  'PILIHAN_LEBIH_DARI_SATU',
  'BENAR_SALAH',
  'MENJODOHKAN',
  'ISIAN_SINGKAT',
  'URAIAN',
];

export const QuestionEditorForm: React.FC<QuestionEditorFormProps> = ({
  initialQuestion,
  nextNumber,
  submitLabel,
  onSave,
  onCancel,
}) => {
  const initialType: QuestionType = initialQuestion
    ? normalizeQuestionType(initialQuestion.tipe)
    : 'PG';
  const initialOpsi = initialQuestion ? parseQuestionOpsi(initialQuestion) : {};
  const initialKunci = initialQuestion ? parseQuestionKunci(initialQuestion) : {};

  const [tipe, setTipe] = useState<QuestionType>(initialType);
  const [pertanyaan, setPertanyaan] = useState<string>(initialQuestion?.pertanyaan ?? '');
  const [bobot, setBobot] = useState<number>(initialQuestion?.bobot ?? 5);

  // PG / PG_KOMPLEKS / PILIHAN_LEBIH_DARI_SATU
  const [options, setOptions] = useState<string[]>(
    initialOpsi.options && initialOpsi.options.length > 0
      ? initialOpsi.options
      : ['', '', '', '']
  );
  const [correctIndex, setCorrectIndex] = useState<number>(initialKunci.correctIndex ?? 0);
  const [correctIndices, setCorrectIndices] = useState<number[]>(
    initialKunci.correctIndices ?? [0, 1]
  );

  // BENAR_SALAH
  const [statements, setStatements] = useState<string[]>(
    initialOpsi.statements && initialOpsi.statements.length > 0
      ? initialOpsi.statements
      : ['', '', '']
  );
  const [bsAnswers, setBsAnswers] = useState<('Benar' | 'Salah')[]>(
    initialKunci.answers && initialKunci.answers.length > 0
      ? initialKunci.answers
      : ['Benar', 'Salah', 'Benar']
  );

  // MENJODOHKAN
  const [leftItems, setLeftItems] = useState<string[]>(
    initialOpsi.left && initialOpsi.left.length > 0 ? initialOpsi.left : ['', '', '']
  );
  const [rightItems, setRightItems] = useState<string[]>(
    initialOpsi.right && initialOpsi.right.length > 0 ? initialOpsi.right : ['', '', '']
  );
  const [pairs, setPairs] = useState<(number | null)[]>(
    initialKunci.pairs && initialKunci.pairs.length > 0 ? initialKunci.pairs : [0, 1, 2]
  );

  // ISIAN_SINGKAT
  const [shortHint, setShortHint] = useState<string>(initialOpsi.hint ?? '');
  const [acceptedAnswersText, setAcceptedAnswersText] = useState<string>(
    (initialKunci.acceptedAnswers ?? ['']).join(', ')
  );

  // URAIAN
  const [essayGuide, setEssayGuide] = useState<string>(initialOpsi.guide ?? '');
  const [essayRubric, setEssayRubric] = useState<string>(initialKunci.rubric ?? '');

  const [formError, setFormError] = useState<string | null>(null);

  const handleTypeChange = (nextType: QuestionType) => {
    setTipe(nextType);
    setFormError(null);
    if (nextType === 'URAIAN' && bobot === 5) {
      setBobot(10);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!pertanyaan.trim()) {
      setFormError('Teks pertanyaan wajib diisi.');
      return;
    }

    let opsiObj: ParsedQuestionOpsi = {};
    let kunciObj: ParsedQuestionKunci = {};

    if (tipe === 'PG') {
      const cleaned = options.map((o) => o.trim());
      if (cleaned.some((o) => !o)) {
        setFormError('Semua pilihan jawaban (A–D) wajib diisi.');
        return;
      }
      opsiObj = { options: cleaned };
      kunciObj = { correctIndex: Math.min(correctIndex, cleaned.length - 1) };
    } else if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
      const cleaned = options.map((o) => o.trim()).filter(Boolean);
      if (cleaned.length < 2) {
        setFormError('Minimal harus ada 2 pilihan jawaban yang terisi.');
        return;
      }
      const validIndices = correctIndices.filter((idx) => idx >= 0 && idx < cleaned.length);
      if (validIndices.length === 0) {
        setFormError('Centang minimal 1 jawaban benar pada kunci jawaban.');
        return;
      }
      opsiObj = { options: cleaned };
      kunciObj = { correctIndices: validIndices };
    } else if (tipe === 'BENAR_SALAH') {
      const cleaned = statements.map((s) => s.trim());
      if (cleaned.length < 1 || cleaned.some((s) => !s)) {
        setFormError('Semua pernyataan Benar/Salah wajib diisi.');
        return;
      }
      opsiObj = { statements: cleaned };
      kunciObj = {
        answers: cleaned.map((_, i) => bsAnswers[i] ?? 'Benar'),
      };
    } else if (tipe === 'MENJODOHKAN') {
      const cleanLeft = leftItems.map((l) => l.trim());
      const cleanRight = rightItems.map((r) => r.trim());
      if (cleanLeft.some((l) => !l) || cleanRight.some((r) => !r)) {
        setFormError('Semua kolom premis kiri dan pilihan kanan wajib diisi.');
        return;
      }
      opsiObj = { left: cleanLeft, right: cleanRight };
      kunciObj = {
        pairs: cleanLeft.map((_, i) => {
          const val = pairs[i];
          return typeof val === 'number' && val >= 0 && val < cleanRight.length ? val : 0;
        }),
      };
    } else if (tipe === 'ISIAN_SINGKAT') {
      const accepted = acceptedAnswersText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (accepted.length === 0) {
        setFormError('Masukkan minimal 1 kunci jawaban singkat.');
        return;
      }
      opsiObj = { hint: shortHint.trim() };
      kunciObj = { acceptedAnswers: accepted };
    } else {
      opsiObj = { guide: essayGuide.trim() };
      kunciObj = { rubric: essayRubric.trim() };
    }

    onSave({
      no: initialQuestion?.no ?? nextNumber,
      tipe,
      pertanyaan: pertanyaan.trim(),
      opsiData: serializeQuestionOpsi(tipe, opsiObj),
      kunciData: serializeQuestionKunci(tipe, kunciObj),
      bobot: Math.max(1, Number(bobot) || 1),
    });

    if (!initialQuestion) {
      setPertanyaan('');
      setOptions(['', '', '', '']);
      setStatements(['', '', '']);
      setLeftItems(['', '', '']);
      setRightItems(['', '', '']);
      setAcceptedAnswersText('');
      setEssayRubric('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <h3 className="text-base font-bold text-slate-900">
          {initialQuestion ? `Edit Soal No. ${initialQuestion.no}` : `Tambah Soal Baru (No. ${nextNumber})`}
        </h3>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
            Batal
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <label className="mb-1.5 block text-sm font-semibold text-slate-800">
            Bentuk Soal (AKM / Kurikulum Merdeka)
          </label>
          <select
            value={tipe}
            onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
            className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
          >
            {ALL_TYPES.map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-4">
          <label className="mb-1.5 block text-sm font-semibold text-slate-800">
            Bobot Skor
          </label>
          <input
            type="number"
            min={1}
            max={100}
            value={bobot}
            onChange={(e) => setBobot(Number(e.target.value))}
            className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-sm font-semibold text-slate-800">
          Teks Pertanyaan / Stimulus Soal
        </label>
        <textarea
          rows={3}
          value={pertanyaan}
          onChange={(e) => setPertanyaan(e.target.value)}
          placeholder="Tulis pertanyaan yang jelas dan mudah dipahami siswa kelas 4 SD..."
          className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-900 focus:border-sky-600 focus:outline-none"
        />
      </div>

      {/* Dynamic Fields per Question Type */}
      {tipe === 'PG' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-800">
              Pilihan Jawaban & Kunci Benar (Pilih 1)
            </span>
          </div>
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <label className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="pg-correct"
                  checked={correctIndex === idx}
                  onChange={() => setCorrectIndex(idx)}
                  className="h-4 w-4 accent-sky-600"
                />
                {String.fromCharCode(65 + idx)}
              </label>
              <input
                type="text"
                value={opt}
                onChange={(e) => {
                  const next = [...options];
                  next[idx] = e.target.value;
                  setOptions(next);
                }}
                placeholder={`Teks pilihan ${String.fromCharCode(65 + idx)}`}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
          ))}
        </div>
      )}

      {(tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-800">
              Daftar Pilihan & Centang Semua Jawaban Benar
            </span>
            <button
              type="button"
              onClick={() => setOptions((prev) => [...prev, ''])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Opsi
            </button>
          </div>
          {options.map((opt, idx) => {
            const isChecked = correctIndices.includes(idx);
            return (
              <div key={idx} className="flex items-center gap-3">
                <label className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() =>
                      setCorrectIndices((prev) =>
                        isChecked
                          ? prev.filter((i) => i !== idx)
                          : [...prev, idx].sort((a, b) => a - b)
                      )
                    }
                    className="h-4 w-4 accent-sky-600"
                  />
                  Benar
                </label>
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = e.target.value;
                    setOptions(next);
                  }}
                  placeholder={`Opsi ${idx + 1}`}
                  className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOptions((prev) => prev.filter((_, i) => i !== idx));
                      setCorrectIndices((prev) =>
                        prev
                          .filter((i) => i !== idx)
                          .map((i) => (i > idx ? i - 1 : i))
                      );
                    }}
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label="Hapus opsi"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tipe === 'BENAR_SALAH' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-800">
              Daftar Pernyataan & Kunci Benar/Salah
            </span>
            <button
              type="button"
              onClick={() => {
                setStatements((prev) => [...prev, '']);
                setBsAnswers((prev) => [...prev, 'Benar']);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Pernyataan
            </button>
          </div>
          {statements.map((stmt, idx) => (
            <div key={idx} className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
              <input
                type="text"
                value={stmt}
                onChange={(e) => {
                  const next = [...statements];
                  next[idx] = e.target.value;
                  setStatements(next);
                }}
                placeholder={`Pernyataan ${idx + 1}`}
                className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
              />
              <select
                value={bsAnswers[idx] ?? 'Benar'}
                onChange={(e) => {
                  const next = [...bsAnswers];
                  next[idx] = e.target.value as 'Benar' | 'Salah';
                  setBsAnswers(next);
                }}
                className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
              >
                <option value="Benar">Benar</option>
                <option value="Salah">Salah</option>
              </select>
              {statements.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setStatements((prev) => prev.filter((_, i) => i !== idx));
                    setBsAnswers((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label="Hapus pernyataan"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tipe === 'MENJODOHKAN' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-800">
                  Premis Kiri & Pasangannya
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLeftItems((prev) => [...prev, '']);
                    setPairs((prev) => [...prev, 0]);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Premis
                </button>
              </div>
              {leftItems.map((left, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={left}
                    onChange={(e) => {
                      const next = [...leftItems];
                      next[idx] = e.target.value;
                      setLeftItems(next);
                    }}
                    placeholder={`Premis ${idx + 1}`}
                    className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                  <select
                    value={pairs[idx] ?? 0}
                    onChange={(e) => {
                      const next = [...pairs];
                      next[idx] = Number(e.target.value);
                      setPairs(next);
                    }}
                    className="h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
                  >
                    {rightItems.map((_, rIdx) => (
                      <option key={rIdx} value={rIdx}>
                        Pasangan {String.fromCharCode(65 + rIdx)}
                      </option>
                    ))}
                  </select>
                  {leftItems.length > 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setLeftItems((prev) => prev.filter((_, i) => i !== idx));
                        setPairs((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-800">
                  Pilihan Kanan (Boleh Lebih Banyak)
                </span>
                <button
                  type="button"
                  onClick={() => setRightItems((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Pilihan Kanan
                </button>
              </div>
              {rightItems.map((right, rIdx) => (
                <div key={rIdx} className="flex items-center gap-2">
                  <span className="w-6 text-center font-mono text-xs font-bold text-slate-500">
                    {String.fromCharCode(65 + rIdx)}
                  </span>
                  <input
                    type="text"
                    value={right}
                    onChange={(e) => {
                      const next = [...rightItems];
                      next[rIdx] = e.target.value;
                      setRightItems(next);
                    }}
                    placeholder={`Pilihan ${String.fromCharCode(65 + rIdx)}`}
                    className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                  {rightItems.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setRightItems((prev) => prev.filter((_, i) => i !== rIdx))}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tipe === 'ISIAN_SINGKAT' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-800">
              Kunci Jawaban Benar (Pisahkan dengan koma jika ada variasi)
            </label>
            <input
              type="text"
              value={acceptedAnswersText}
              onChange={(e) => setAcceptedAnswersText(e.target.value)}
              placeholder="Contoh: 24, dua puluh empat"
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">
              Koreksi otomatis mengabaikan huruf kapital & spasi berlebih.
            </p>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-800">
              Petunjuk Pengisian (Opsional)
            </label>
            <input
              type="text"
              value={shortHint}
              onChange={(e) => setShortHint(e.target.value)}
              placeholder="Contoh: Tulis angkanya saja"
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>
      )}

      {tipe === 'URAIAN' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-800">
              Pedoman Penskoran / Kunci Uraian Guru
            </label>
            <textarea
              rows={3}
              value={essayRubric}
              onChange={(e) => setEssayRubric(e.target.value)}
              placeholder="Tulis poin jawaban ideal sebagai acuan koreksi guru..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-800">
              Petunjuk untuk Siswa (Opsional)
            </label>
            <textarea
              rows={3}
              value={essayGuide}
              onChange={(e) => setEssayGuide(e.target.value)}
              placeholder="Contoh: Tuliskan langkah-langkah pengerjaannya..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>
      )}

      {formError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {formError}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-sky-700"
        >
          <Save className="h-4 w-4" />
          {submitLabel}
        </button>
      </div>
    </form>
  );
};
