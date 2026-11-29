import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  PlusCircle,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  QUESTION_TYPE_LABELS,
  type QuestionType,
  type RawQuestion,
} from '../../types';
import { normalizeQuestionType, parseQuestionKunci, parseQuestionOpsi } from '../../utils/questionParser';
import { saveQuestions } from '../../services/gasApi';
import {
  extractQuestionsFromPdfWithGemini,
  generateQuestionsWithGemini,
  getTeacherGeminiKey,
  setTeacherGeminiKey,
} from '../../services/geminiClient';
import { QuestionEditorForm } from './QuestionEditorForm';

interface QuestionBankTabProps {
  questions: RawQuestion[];
  defaultSubject: string;
  onQuestionsUpdated: (next: RawQuestion[]) => void;
}

const SD4_SUBJECTS = [
  'Matematika',
  'IPAS (Ilmu Pengetahuan Alam dan Sosial)',
  'Bahasa Indonesia',
  'Pendidikan Pancasila',
  'Bahasa Inggris',
  'Pendidikan Agama Islam',
  'Seni Rupa',
  'PJOK',
];

const ALL_QUESTION_TYPES: QuestionType[] = [
  'PG',
  'PG_KOMPLEKS',
  'PILIHAN_LEBIH_DARI_SATU',
  'BENAR_SALAH',
  'MENJODOHKAN',
  'ISIAN_SINGKAT',
  'URAIAN',
];

export const QuestionBankTab: React.FC<QuestionBankTabProps> = ({
  questions,
  defaultSubject,
  onQuestionsUpdated,
}) => {
  const [inputMode, setInputMode] = useState<'manual' | 'pdf' | 'ai'>('manual');
  const [editingQuestion, setEditingQuestion] = useState<RawQuestion | null>(null);
  const [filterType, setFilterType] = useState<string>('ALL');

  // Spreadsheet Save State
  const [saveMode, setSaveMode] = useState<'replace' | 'append'>('replace');
  const [isSavingSheet, setIsSavingSheet] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  // BYOK Gemini API Key State
  const [geminiKey, setGeminiKey] = useState<string>(() => getTeacherGeminiKey());
  const [showKey, setShowKey] = useState(false);
  const [showKeyGuide, setShowKeyGuide] = useState(false);
  const [keySavedNotice, setKeySavedNotice] = useState(false);

  // AI Generator State
  const [aiSubject, setAiSubject] = useState<string>(
    defaultSubject || 'Matematika'
  );
  const [aiTopic, setAiTopic] = useState<string>('');
  const [aiCount, setAiCount] = useState<number>(5);
  const [aiSelectedTypes, setAiSelectedTypes] = useState<QuestionType[]>([
    'PG',
    'PG_KOMPLEKS',
    'ISIAN_SINGKAT',
  ]);
  const [aiCustomNote, setAiCustomNote] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);

  // PDF Extractor State
  const [pdfFileName, setPdfFileName] = useState<string>('');
  const [pdfBase64, setPdfBase64] = useState<string>('');
  const [pdfTargetTypes, setPdfTargetTypes] = useState<QuestionType[]>([
    'PG',
    'PG_KOMPLEKS',
    'BENAR_SALAH',
    'MENJODOHKAN',
    'ISIAN_SINGKAT',
    'URAIAN',
  ]);
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);

  // Staged Preview Questions (from PDF or AI before committing to Question Bank)
  const [stagedQuestions, setStagedQuestions] = useState<RawQuestion[]>([]);
  const [editingStagedIdx, setEditingStagedIdx] = useState<number | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const renumberQuestions = (list: RawQuestion[]): RawQuestion[] =>
    list.map((q, idx) => ({ ...q, no: idx + 1 }));

  const handleSaveGeminiKey = () => {
    setTeacherGeminiKey(geminiKey);
    setKeySavedNotice(true);
    setTimeout(() => setKeySavedNotice(false), 2500);
  };

  const handleManualAddOrUpdate = (saved: RawQuestion) => {
    if (editingQuestion) {
      const updated = questions.map((q) => (q.no === editingQuestion.no ? saved : q));
      onQuestionsUpdated(renumberQuestions(updated));
      setEditingQuestion(null);
    } else {
      onQuestionsUpdated(renumberQuestions([...questions, saved]));
    }
    setSheetStatus(null);
  };

  const handleDeleteQuestion = (no: number) => {
    const filtered = questions.filter((q) => q.no !== no);
    onQuestionsUpdated(renumberQuestions(filtered));
    setSheetStatus(null);
  };

  const handleSaveAllToSpreadsheet = async () => {
    setIsSavingSheet(true);
    setSheetStatus(null);
    try {
      const payload = renumberQuestions(questions);
      await saveQuestions(payload, saveMode);
      onQuestionsUpdated(payload);
      setSheetStatus({
        ok: true,
        msg: `${payload.length} soal berhasil disimpan ke Google Spreadsheet (mode: ${
          saveMode === 'replace' ? 'Timpa Semua' : 'Tambahkan'
        }).`,
      });
    } catch (err) {
      setSheetStatus({
        ok: false,
        msg:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan soal ke Google Spreadsheet.',
      });
    } finally {
      setIsSavingSheet(false);
    }
  };

  const handleToggleType = (
    type: QuestionType,
    list: QuestionType[],
    setter: React.Dispatch<React.SetStateAction<QuestionType[]>>
  ) => {
    if (list.includes(type)) {
      if (list.length > 1) {
        setter(list.filter((t) => t !== type));
      }
    } else {
      setter([...list, type]);
    }
  };

  const handleGenerateAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError(null);
    if (!aiTopic.trim()) {
      setAiError('Tuliskan topik atau materi pelajaran terlebih dahulu.');
      return;
    }

    setTeacherGeminiKey(geminiKey);
    setIsGenerating(true);

    try {
      const generated = await generateQuestionsWithGemini({
        subject: aiSubject,
        topic: aiTopic.trim(),
        count: aiCount,
        questionTypes: aiSelectedTypes,
        customInstructions: aiCustomNote.trim(),
      });
      setStagedQuestions(generated);
      setEditingStagedIdx(null);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Gagal membuat soal menggunakan Gemini AI.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePdfFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setAiError(null);
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setAiError('Harap pilih file berformat PDF (.pdf).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setAiError('Ukuran file PDF maksimal 15 MB.');
      return;
    }

    setPdfFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64Part = result.includes(',') ? result.split(',')[1] : result;
      setPdfBase64(base64Part);
    };
    reader.readAsDataURL(file);
  };

  const handleExtractPdf = async () => {
    setAiError(null);
    if (!pdfBase64) {
      setAiError('Silakan unggah file PDF soal terlebih dahulu.');
      return;
    }

    setTeacherGeminiKey(geminiKey);
    setIsExtractingPdf(true);

    try {
      const extracted = await extractQuestionsFromPdfWithGemini({
        pdfBase64,
        mimeType: 'application/pdf',
        defaultSubject: defaultSubject || aiSubject,
        targetTypes: pdfTargetTypes,
      });
      setStagedQuestions(extracted);
      setEditingStagedIdx(null);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Gagal mengekstrak soal dari PDF.'
      );
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const handleCommitStagedToBank = () => {
    const merged = renumberQuestions([...questions, ...stagedQuestions]);
    onQuestionsUpdated(merged);
    setStagedQuestions([]);
    setEditingStagedIdx(null);
    setSheetStatus({
      ok: true,
      msg: `${stagedQuestions.length} soal hasil pratinjau telah ditambahkan ke Bank Soal lokal. Jangan lupa klik "Simpan ke Spreadsheet".`,
    });
  };

  const filteredQuestions =
    filterType === 'ALL'
      ? questions
      : questions.filter((q) => normalizeQuestionType(q.tipe) === filterType);

  const renderAnswerPreview = (q: RawQuestion) => {
    const tipe = normalizeQuestionType(q.tipe);
    const opsi = parseQuestionOpsi(q);
    const kunci = parseQuestionKunci(q);

    if (tipe === 'PG') {
      const idx = kunci.correctIndex ?? 0;
      return `Kunci: ${String.fromCharCode(65 + idx)} (${opsi.options?.[idx] ?? '-'})`;
    }
    if (tipe === 'PG_KOMPLEKS' || tipe === 'PILIHAN_LEBIH_DARI_SATU') {
      const letters = (kunci.correctIndices ?? []).map((i) => String.fromCharCode(65 + i));
      return `Kunci: ${letters.join(', ')}`;
    }
    if (tipe === 'BENAR_SALAH') {
      return `Kunci: ${(kunci.answers ?? []).join(' / ')}`;
    }
    if (tipe === 'MENJODOHKAN') {
      return `${opsi.left?.length ?? 0} pasangan menjodohkan`;
    }
    if (tipe === 'ISIAN_SINGKAT') {
      return `Kunci: ${(kunci.acceptedAnswers ?? []).join(' | ')}`;
    }
    return `Rubrik: ${kunci.rubric || 'Koreksi manual guru'}`;
  };

  return (
    <div className="space-y-8">
      {/* Mode Selector: 3 Ways to Add Questions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Input & Pembuatan Soal</h2>
          <p className="text-sm text-slate-500">
            Pilih metode input manual, ekstrak dari file PDF, atau buat otomatis dengan AI Gemini.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setInputMode('manual')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              inputMode === 'manual'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PlusCircle className="h-4 w-4" />
            1. Input Manual
          </button>
          <button
            type="button"
            onClick={() => setInputMode('pdf')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              inputMode === 'pdf'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-4 w-4" />
            2. Ekstrak PDF
          </button>
          <button
            type="button"
            onClick={() => setInputMode('ai')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              inputMode === 'ai'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Cpu className="h-4 w-4" />
            3. Generator AI Gemini
          </button>
        </div>
      </div>

      {/* BYOK Gemini API Key Panel (visible in PDF & AI modes) */}
      {(inputMode === 'pdf' || inputMode === 'ai') && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Gemini API Key Pribadi Guru (BYOK)
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Disimpan aman hanya di browser perangkat Anda (localStorage). Digunakan untuk fitur Ekstrak PDF & Generator Soal AI (model gemini-2.5-flash).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowKeyGuide((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50 whitespace-nowrap"
            >
              Panduan Cara Mendapatkan API Key
              {showKeyGuide ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {showKeyGuide && (
            <div className="mt-4 rounded-xl border border-sky-200 bg-white p-4 text-xs leading-relaxed text-slate-700">
              <p className="font-bold text-slate-900">
                Cara Mendapatkan Gemini API Key Gratis dari Google AI Studio:
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>
                  Buka halaman{' '}
                  <span className="font-mono font-semibold text-sky-700">
                    aistudio.google.com
                  </span>{' '}
                  dan masuk menggunakan akun Google (atau akun belajar.id).
                </li>
                <li>
                  Klik menu <strong>Get API key</strong> di sebelah kiri, lalu tekan tombol{' '}
                  <strong>Create API key</strong>.
                </li>
                <li>
                  Pilih proyek Google Cloud (atau buat proyek baru), kemudian salin kode kunci yang diawali huruf{' '}
                  <span className="font-mono">AIza...</span>.
                </li>
                <li>
                  Tempelkan pada kolom di bawah ini lalu klik <strong>Simpan API Key</strong>.
                </li>
              </ol>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[260px] flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="Tempel Gemini API Key Anda di sini (AIza...)"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-11 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700"
                aria-label={showKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveGeminiKey}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white transition-colors hover:bg-sky-700 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              Simpan API Key
            </button>

            {keySavedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Tersimpan di browser
              </span>
            )}
          </div>
        </div>
      )}

      {/* Cara 1: Input Manual */}
      {inputMode === 'manual' && (
        <QuestionEditorForm
          key={editingQuestion ? `edit-${editingQuestion.no}` : `new-${questions.length}`}
          initialQuestion={editingQuestion}
          nextNumber={questions.length + 1}
          submitLabel={editingQuestion ? 'Perbarui Soal' : 'Tambahkan ke Bank Soal'}
          onSave={handleManualAddOrUpdate}
          onCancel={editingQuestion ? () => setEditingQuestion(null) : undefined}
        />
      )}

      {/* Cara 2: Ekstrak Soal dari PDF */}
      {inputMode === 'pdf' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Ekstrak Soal Otomatis dari File PDF
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Unggah naskah soal PDF (maks. 15 MB). Gemini AI akan membaca dan memformat soal agar siap Anda periksa sebelum disimpan.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <Upload className="h-8 w-8 text-sky-600" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              {pdfFileName ? `File dipilih: ${pdfFileName}` : 'Pilih file PDF soal ujian'}
            </p>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-sky-700 border border-sky-200 hover:bg-sky-50">
              <Upload className="h-3.5 w-3.5" />
              Pilih File PDF
              <input
                type="file"
                accept="application/pdf"
                onChange={handlePdfFileChange}
                className="hidden"
              />
            </label>
          </div>

          <div>
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Tipe Soal Target yang Diizinkan saat Ekstraksi
            </span>
            <div className="flex flex-wrap gap-2">
              {ALL_QUESTION_TYPES.map((t) => {
                const active = pdfTargetTypes.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleToggleType(t, pdfTargetTypes, setPdfTargetTypes)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-sky-600 bg-sky-50 text-sky-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {QUESTION_TYPE_LABELS[t]}
                  </button>
                );
              })}
            </div>
          </div>

          {aiError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{aiError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleExtractPdf}
              disabled={isExtractingPdf || !pdfBase64}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
            >
              {isExtractingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              {isExtractingPdf ? 'Sedang Membaca PDF...' : 'Ekstrak Soal dari PDF'}
            </button>
          </div>
        </div>
      )}

      {/* Cara 3: Generate Soal Otomatis dengan Gemini AI */}
      {inputMode === 'ai' && (
        <form
          onSubmit={handleGenerateAi}
          className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Buat Soal Otomatis Kelas 4 SD dengan Gemini AI
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Menghasilkan soal berstandar AKM & Kurikulum Merdeka sesuai tingkat kognitif anak usia 9–10 tahun.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                Mata Pelajaran (Kelas 4 SD)
              </label>
              <select
                value={SD4_SUBJECTS.includes(aiSubject) ? aiSubject : 'CUSTOM'}
                onChange={(e) =>
                  setAiSubject(e.target.value === 'CUSTOM' ? '' : e.target.value)
                }
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {SD4_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
                <option value="CUSTOM">Mata Pelajaran Lainnya...</option>
              </select>
              {!SD4_SUBJECTS.includes(aiSubject) && (
                <input
                  type="text"
                  value={aiSubject}
                  onChange={(e) => setAiSubject(e.target.value)}
                  placeholder="Ketik nama mata pelajaran"
                  className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                />
              )}
            </div>

            <div className="sm:col-span-5">
              <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                Topik / Materi Pelajaran
              </label>
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="Contoh: Pecahan Senilai, Perubahan Wujud Benda"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                Jumlah Soal
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-800">
              Centang Bentuk Soal yang Diinginkan (Bisa Campuran)
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {ALL_QUESTION_TYPES.map((t) => {
                const checked = aiSelectedTypes.includes(t);
                return (
                  <label
                    key={t}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-xs font-semibold transition-colors ${
                      checked
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        handleToggleType(t, aiSelectedTypes, setAiSelectedTypes)
                      }
                      className="h-4 w-4 accent-sky-600"
                    />
                    <span>{QUESTION_TYPE_LABELS[t]}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-800">
              Arahan Tambahan (Opsional)
            </label>
            <input
              type="text"
              value={aiCustomNote}
              onChange={(e) => setAiCustomNote(e.target.value)}
              placeholder="Contoh: Gunakan soal cerita kehidupan sehari-hari di sekolah"
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>

          {aiError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{aiError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Cpu className="h-4 w-4" />
              )}
              {isGenerating ? 'Sedang Membuat Soal...' : 'Generate Soal dengan Gemini AI'}
            </button>
          </div>
        </form>
      )}

      {/* Staged Preview Panel (for AI / PDF results before adding to Bank) */}
      {stagedQuestions.length > 0 && (
        <div className="rounded-2xl border border-sky-300 bg-sky-50/40 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Pratinjau Soal Hasil Proses AI ({stagedQuestions.length} Butir)
              </h3>
              <p className="text-xs text-slate-600">
                Periksa atau edit soal di bawah sebelum memasukkannya ke Bank Soal aktif.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStagedQuestions([])}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Buang Pratinjau
              </button>
              <button
                type="button"
                onClick={handleCommitStagedToBank}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Masukkan ke Bank Soal
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {stagedQuestions.map((sq, idx) =>
              editingStagedIdx === idx ? (
                <QuestionEditorForm
                  key={`staged-edit-${idx}`}
                  initialQuestion={sq}
                  nextNumber={idx + 1}
                  submitLabel="Simpan Perubahan Pratinjau"
                  onSave={(updated) => {
                    setStagedQuestions((prev) =>
                      prev.map((item, i) => (i === idx ? { ...updated, no: idx + 1 } : item))
                    );
                    setEditingStagedIdx(null);
                  }}
                  onCancel={() => setEditingStagedIdx(null)}
                />
              ) : (
                <div
                  key={idx}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-sky-700">#{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700">
                        {QUESTION_TYPE_LABELS[normalizeQuestionType(sq.tipe)]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Bobot {sq.bobot}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {sq.pertanyaan}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{renderAnswerPreview(sq)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingStagedIdx(idx)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                      title="Edit soal pratinjau"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setStagedQuestions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded-lg border border-slate-200 p-2 text-red-600 hover:bg-red-50"
                      title="Hapus soal pratinjau"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Bank Soal Aktif Table + Save to Spreadsheet */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <BookOpenCheck className="h-5 w-5 text-sky-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Daftar Bank Soal Aktif ({questions.length} Butir)
              </h3>
              <p className="text-xs text-slate-500">
                Perubahan lokal baru berlaku untuk siswa setelah disimpan ke Google Spreadsheet.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Semua Tipe ({questions.length})</option>
              {ALL_QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {QUESTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>

            <select
              value={saveMode}
              onChange={(e) => setSaveMode(e.target.value as 'replace' | 'append')}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="replace">Mode: Timpa Semua (Replace)</option>
              <option value="append">Mode: Tambahkan (Append)</option>
            </select>

            <button
              type="button"
              onClick={handleSaveAllToSpreadsheet}
              disabled={isSavingSheet}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
            >
              {isSavingSheet ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isSavingSheet ? 'Menyimpan...' : 'Simpan ke Spreadsheet'}
            </button>
          </div>
        </div>

        {sheetStatus && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
              sheetStatus.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {sheetStatus.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{sheetStatus.msg}</span>
          </div>
        )}

        {filteredQuestions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
            Belum ada soal pada bank soal ini. Tambahkan soal secara manual, ekstrak PDF, atau generate dengan Gemini AI di atas.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredQuestions.map((q) => {
              const tipe = normalizeQuestionType(q.tipe);
              return (
                <div
                  key={q.no}
                  className="flex flex-wrap items-start justify-between gap-4 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-sky-700 tabular-nums">
                        No. {q.no}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700">
                        {QUESTION_TYPE_LABELS[tipe]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Bobot {q.bobot}</span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-sm font-semibold text-slate-900">
                      {q.pertanyaan}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{renderAnswerPreview(q)}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('manual');
                        setEditingQuestion(q);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(q.no)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
