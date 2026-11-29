import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  HelpCircle,
  Loader2,
  Send,
} from 'lucide-react';
import {
  QUESTION_TYPE_LABELS,
  type ExamSettings,
  type LocalExamProgress,
  type RawQuestion,
  type Student,
  type StudentAnswerValue,
} from '../types';
import { normalizeQuestionType, parseQuestionOpsi } from '../utils/questionParser';
import { gradeStudentExam, isQuestionAnswered } from '../utils/scoring';
import { submitExamWithRetry } from '../services/gasApi';

interface StudentExamViewProps {
  student: Student;
  settings: ExamSettings;
  questions: RawQuestion[];
  onFinishToHome: () => void;
}

const CELEBRATION_IMAGE =
  '/src/assets/images/exam_complete_celebration_1795944658687.jpg';

function shuffleNumbers(nums: number[]): number[] {
  const arr = [...nums];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const StudentExamView: React.FC<StudentExamViewProps> = ({
  student,
  settings,
  questions,
  onFinishToHome,
}) => {
  const storageKey = `cbt_progress_${student.id}_${settings.Mata_Pelajaran}`;
  const durationSeconds = Math.max(1, Number(settings.Durasi_Menit) || 60) * 60;

  // Initialize or restore saved progress
  const initialProgress = useMemo<LocalExamProgress>(() => {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as LocalExamProgress;
        if (
          parsed &&
          parsed.studentId === student.id &&
          Array.isArray(parsed.questionOrder) &&
          parsed.questionOrder.length === questions.length
        ) {
          return parsed;
        }
      } catch {
        // Ignore corrupted progress
      }
    }

    const baseOrder = [...questions].sort((a, b) => a.no - b.no).map((q) => q.no);
    const shouldShuffle = String(settings.Acak_Soal || '').trim().toUpperCase() === 'YA';
    return {
      studentId: student.id,
      mapel: settings.Mata_Pelajaran,
      startedAt: Date.now(),
      questionOrder: shouldShuffle ? shuffleNumbers(baseOrder) : baseOrder,
      answers: {},
      raguRagu: {},
      currentIndex: 0,
    };
  }, [questions, settings.Acak_Soal, settings.Mata_Pelajaran, storageKey, student.id]);

  const [answers, setAnswers] = useState<Record<number, StudentAnswerValue>>(
    initialProgress.answers
  );
  const [raguRagu, setRaguRagu] = useState<Record<number, boolean>>(
    initialProgress.raguRagu
  );
  const [currentIndex, setCurrentIndex] = useState<number>(
    Math.min(initialProgress.currentIndex || 0, Math.max(0, questions.length - 1))
  );
  const [questionOrder] = useState<number[]>(initialProgress.questionOrder);
  const [startedAt] = useState<number>(initialProgress.startedAt);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    const elapsed = Math.floor((Date.now() - initialProgress.startedAt) / 1000);
    return Math.max(0, durationSeconds - elapsed);
  });

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [celebrationImgFailed, setCelebrationImgFailed] = useState(false);

  const autoSubmittedRef = useRef(false);

  const orderedQuestions = useMemo(() => {
    const byNo = new Map(questions.map((q) => [q.no, q]));
    const list = questionOrder
      .map((no) => byNo.get(no))
      .filter((q): q is RawQuestion => Boolean(q));
    return list.length > 0 ? list : questions;
  }, [questionOrder, questions]);

  // Persist local auto-save whenever state changes
  useEffect(() => {
    if (isCompleted) return;
    const payload: LocalExamProgress = {
      studentId: student.id,
      mapel: settings.Mata_Pelajaran,
      startedAt,
      questionOrder,
      answers,
      raguRagu,
      currentIndex,
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    answers,
    currentIndex,
    isCompleted,
    questionOrder,
    raguRagu,
    settings.Mata_Pelajaran,
    startedAt,
    storageKey,
    student.id,
  ]);

  const handleFinalSubmit = useCallback(async () => {
    if (isSubmitting || isCompleted) return;
    setIsSubmitting(true);
    setSubmitError(null);
    setShowConfirmModal(false);

    const graded = gradeStudentExam(orderedQuestions, answers);

    try {
      await submitExamWithRetry(
        {
          id: student.id,
          nama: student.nama,
          kelas: student.kelas,
          mapel: settings.Mata_Pelajaran,
          skorOtomatis: graded.skorOtomatis,
          nilaiAkhir: graded.nilaiAkhir,
          statusKoreksi: graded.statusKoreksi,
          jumlahBenar: graded.jumlahBenar,
          jumlahSalah: graded.jumlahSalah,
          jawabanPerSoal: graded.jawabanPerSoal,
          detailJawaban: JSON.stringify(graded.detailJawabanMap),
        },
        (attempt, maxAttempts) => {
          if (attempt === 1) {
            setRetryStatus('Mengirim jawaban kamu ke Bapak/Ibu Guru...');
          } else {
            setRetryStatus(
              `Jaringan sibuk, mencoba mengirim ulang (${attempt}/${maxAttempts})...`
            );
          }
        }
      );

      localStorage.removeItem(storageKey);
      setIsCompleted(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengirim jawaban. Periksa koneksi internet dan coba tekan tombol kirim lagi.';
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
      setRetryStatus(null);
    }
  }, [
    answers,
    isCompleted,
    isSubmitting,
    orderedQuestions,
    settings.Mata_Pelajaran,
    storageKey,
    student.id,
    student.kelas,
    student.nama,
  ]);

  // Countdown timer
  useEffect(() => {
    if (isCompleted) return;
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const next = Math.max(0, durationSeconds - elapsed);
      setRemainingSeconds(next);

      if (next <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleFinalSubmit();
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [durationSeconds, handleFinalSubmit, isCompleted, startedAt]);

  const currentQuestion = orderedQuestions[currentIndex];
  const currentTipe = currentQuestion
    ? normalizeQuestionType(currentQuestion.tipe)
    : 'PG';
  const currentOpsi = useMemo(
    () => (currentQuestion ? parseQuestionOpsi(currentQuestion) : {}),
    [currentQuestion]
  );

  const summaryCounts = useMemo(() => {
    let answered = 0;
    let doubtful = 0;
    for (const q of orderedQuestions) {
      if (raguRagu[q.no]) doubtful += 1;
      if (isQuestionAnswered(q, answers[q.no])) answered += 1;
    }
    return {
      answered,
      doubtful,
      unanswered: orderedQuestions.length - answered,
    };
  }, [answers, orderedQuestions, raguRagu]);

  const updateAnswer = (qNo: number, val: StudentAnswerValue) => {
    setAnswers((prev) => ({
      ...prev,
      [qNo]: val,
    }));
  };

  const toggleRaguRagu = (qNo: number) => {
    setRaguRagu((prev) => ({
      ...prev,
      [qNo]: !prev[qNo],
    }));
  };

  // Completion Screen (Opsi B — Nilai Dirahasiakan dari Siswa)
  if (isCompleted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-44 w-44 items-center justify-center overflow-hidden rounded-2xl bg-white">
            {!celebrationImgFailed ? (
              <img
                src={CELEBRATION_IMAGE}
                alt="Ilustrasi bintang keberhasilan ujian selesai"
                referrerPolicy="no-referrer"
                onError={() => setCelebrationImgFailed(true)}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-32 w-32 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-16 w-16" />
              </div>
            )}
          </div>

          <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-1.5 text-sm font-bold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Jawaban Tersimpan
          </div>

          <h1 className="mt-4 text-2xl font-extrabold text-slate-900 sm:text-3xl [text-wrap:balance]">
            Hebat! Ujian Selesai!
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-700 sm:text-lg">
            Jawaban kamu sudah berhasil terkirim ke Bapak/Ibu Guru.
          </p>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="font-bold text-slate-900">{student.nama}</p>
            <p className="mt-0.5 text-slate-600">
              Kelas {student.kelas} · {settings.Mata_Pelajaran}
            </p>
          </div>

          <button
            type="button"
            onClick={onFinishToHome}
            className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 text-base font-bold text-white transition-colors hover:bg-sky-700 sm:w-auto"
          >
            Kembali ke Halaman Utama
          </button>
        </div>
      </div>
    );
  }

  const isCriticalTime = remainingSeconds <= 60;
  const isWarningTime = remainingSeconds > 60 && remainingSeconds <= 300;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Sticky Exam Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900 sm:text-lg">
              {student.nama}
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-600 sm:text-sm">
              <span>Kelas {student.kelas}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate font-semibold text-sky-700">
                {settings.Mata_Pelajaran}
              </span>
            </div>
          </div>

          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 font-mono text-base font-bold tabular-nums transition-colors sm:px-4 sm:text-lg ${
              isCriticalTime
                ? 'animate-pulse border-red-300 bg-red-600 text-white'
                : isWarningTime
                  ? 'border-amber-300 bg-amber-100 text-amber-900'
                  : 'border-sky-200 bg-sky-50 text-sky-900'
            }`}
            aria-live="polite"
          >
            <Clock className="h-5 w-5 shrink-0" />
            <span>{formatDuration(remainingSeconds)}</span>
            {isCriticalTime && (
              <span className="hidden text-xs font-sans font-bold sm:inline">
                · Segera Selesai!
              </span>
            )}
            {isWarningTime && (
              <span className="hidden text-xs font-sans font-semibold sm:inline">
                · Waktu Hampir Habis
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Two-Zone Exam Layout */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left Zone: Question Card (~70%) */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 lg:col-span-8">
          {currentQuestion ? (
            <div>
              {/* Question Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <span className="font-bold text-sky-700 tabular-nums">
                    Soal {currentIndex + 1} dari {orderedQuestions.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700">
                    {QUESTION_TYPE_LABELS[currentTipe]}
                  </span>
                </div>

                {raguRagu[currentQuestion.no] && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700">
                    <Flag className="h-3.5 w-3.5" />
                    Ditandai Ragu-Ragu
                  </span>
                )}
              </div>

              {/* Question Text */}
              <div className="mt-5">
                <p className="whitespace-pre-line text-lg font-semibold leading-relaxed text-slate-900 sm:text-xl">
                  {currentQuestion.pertanyaan}
                </p>
              </div>

              {/* Answer Input Area by Type */}
              <div className="mt-6">
                {/* 1. PG (Single Choice) */}
                {currentTipe === 'PG' && (
                  <div className="space-y-3" role="radiogroup" aria-label="Pilihan jawaban">
                    {(currentOpsi.options ?? []).map((opt, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isSelected = answers[currentQuestion.no] === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => updateAnswer(currentQuestion.no, idx)}
                          className={`flex min-h-[56px] w-full items-center gap-4 rounded-xl border p-4 text-left transition-colors ${
                            isSelected
                              ? 'border-sky-600 bg-sky-50 text-sky-950'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-sky-300 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-base font-bold ${
                              isSelected
                                ? 'border-sky-600 bg-sky-600 text-white'
                                : 'border-slate-300 bg-slate-50 text-slate-700'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="text-base font-medium leading-snug sm:text-lg">
                            {opt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 2 & 3. PG_KOMPLEKS / PILIHAN_LEBIH_DARI_SATU */}
                {(currentTipe === 'PG_KOMPLEKS' ||
                  currentTipe === 'PILIHAN_LEBIH_DARI_SATU') && (
                  <div className="space-y-3">
                    <p className="flex items-center gap-2 text-sm font-semibold text-sky-700">
                      <HelpCircle className="h-4 w-4" />
                      Pilih lebih dari satu jawaban yang benar (boleh mencentang lebih dari 1 kotak).
                    </p>
                    {(currentOpsi.options ?? []).map((opt, idx) => {
                      const currentArr = Array.isArray(answers[currentQuestion.no])
                        ? (answers[currentQuestion.no] as number[])
                        : [];
                      const isChecked = currentArr.includes(idx);

                      const toggleOpt = () => {
                        const next = isChecked
                          ? currentArr.filter((item) => item !== idx)
                          : [...currentArr, idx].sort((a, b) => a - b);
                        updateAnswer(currentQuestion.no, next);
                      };

                      return (
                        <button
                          key={idx}
                          type="button"
                          role="checkbox"
                          aria-checked={isChecked}
                          onClick={toggleOpt}
                          className={`flex min-h-[56px] w-full items-center gap-4 rounded-xl border p-4 text-left transition-colors ${
                            isChecked
                              ? 'border-sky-600 bg-sky-50 text-sky-950'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-sky-300 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                              isChecked
                                ? 'border-sky-600 bg-sky-600 text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-4 w-4 stroke-[3]" />
                          </span>
                          <span className="text-base font-medium leading-snug sm:text-lg">
                            {opt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 4. BENAR_SALAH */}
                {currentTipe === 'BENAR_SALAH' && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-sky-700">
                      Pilih Benar atau Salah untuk setiap pernyataan di bawah ini:
                    </p>
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <table className="w-full text-left">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                          <tr>
                            <th className="px-4 py-3">Pernyataan</th>
                            <th className="w-44 px-4 py-3 text-center">Pilihan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {(currentOpsi.statements ?? []).map((stmt, idx) => {
                            const currentArr = Array.isArray(answers[currentQuestion.no])
                              ? ([...(answers[currentQuestion.no] as ('Benar' | 'Salah' | '')[])])
                              : [];
                            const val = currentArr[idx] || '';

                            const setChoice = (choice: 'Benar' | 'Salah') => {
                              const next = [...currentArr];
                              while (next.length < (currentOpsi.statements?.length ?? 0)) {
                                next.push('');
                              }
                              next[idx] = choice;
                              updateAnswer(currentQuestion.no, next);
                            };

                            return (
                              <tr key={idx}>
                                <td className="px-4 py-3.5 text-base font-medium text-slate-800">
                                  {stmt}
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setChoice('Benar')}
                                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors ${
                                        val === 'Benar'
                                          ? 'border-emerald-600 bg-emerald-600 text-white'
                                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      Benar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setChoice('Salah')}
                                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors ${
                                        val === 'Salah'
                                          ? 'border-red-600 bg-red-600 text-white'
                                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      Salah
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 5. MENJODOHKAN */}
                {currentTipe === 'MENJODOHKAN' && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-sky-700">
                      Pasangkan setiap pernyataan di sebelah kiri dengan pasangan yang tepat di sebelah kanan:
                    </p>
                    <div className="space-y-3">
                      {(currentOpsi.left ?? []).map((leftText, idx) => {
                        const currentArr = Array.isArray(answers[currentQuestion.no])
                          ? ([...(answers[currentQuestion.no] as (number | null)[])])
                          : [];
                        const chosenIdx =
                          currentArr[idx] !== undefined && currentArr[idx] !== null
                            ? String(currentArr[idx])
                            : '';

                        const handlePairChange = (valStr: string) => {
                          const next = [...currentArr];
                          while (next.length < (currentOpsi.left?.length ?? 0)) {
                            next.push(null);
                          }
                          next[idx] = valStr === '' ? null : Number(valStr);
                          updateAnswer(currentQuestion.no, next);
                        };

                        return (
                          <div
                            key={idx}
                            className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 sm:items-center"
                          >
                            <div className="sm:col-span-6">
                              <span className="text-xs font-bold text-slate-500">
                                Pernyataan {idx + 1}
                              </span>
                              <p className="mt-0.5 text-base font-semibold text-slate-900">
                                {leftText}
                              </p>
                            </div>
                            <div className="sm:col-span-6">
                              <select
                                aria-label={`Pilih pasangan untuk ${leftText}`}
                                value={chosenIdx}
                                onChange={(e) => handlePairChange(e.target.value)}
                                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                              >
                                <option value="">-- Pilih Pasangan --</option>
                                {(currentOpsi.right ?? []).map((rightText, rIdx) => (
                                  <option key={rIdx} value={String(rIdx)}>
                                    {String.fromCharCode(65 + rIdx)}. {rightText}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 6. ISIAN_SINGKAT */}
                {currentTipe === 'ISIAN_SINGKAT' && (
                  <div className="space-y-2.5">
                    <label
                      htmlFor={`short-answer-${currentQuestion.no}`}
                      className="block text-sm font-semibold text-sky-700"
                    >
                      Ketik jawaban singkat kamu pada kotak di bawah ini:
                    </label>
                    <input
                      id={`short-answer-${currentQuestion.no}`}
                      type="text"
                      value={
                        typeof answers[currentQuestion.no] === 'string'
                          ? (answers[currentQuestion.no] as string)
                          : ''
                      }
                      onChange={(e) => updateAnswer(currentQuestion.no, e.target.value)}
                      placeholder={currentOpsi.hint || 'Tulis jawaban singkat kamu di sini...'}
                      className="h-14 w-full rounded-xl border border-slate-300 bg-white px-4 text-lg font-semibold text-slate-900 transition-colors focus:border-sky-600 focus:outline-none"
                    />
                  </div>
                )}

                {/* 7. URAIAN */}
                {currentTipe === 'URAIAN' && (
                  <div className="space-y-2.5">
                    <label
                      htmlFor={`essay-answer-${currentQuestion.no}`}
                      className="block text-sm font-semibold text-sky-700"
                    >
                      Tuliskan penjelasan jawaban kamu secara lengkap:
                    </label>
                    <textarea
                      id={`essay-answer-${currentQuestion.no}`}
                      rows={6}
                      value={
                        typeof answers[currentQuestion.no] === 'string'
                          ? (answers[currentQuestion.no] as string)
                          : ''
                      }
                      onChange={(e) => updateAnswer(currentQuestion.no, e.target.value)}
                      placeholder={
                        currentOpsi.guide || 'Tulis jawaban uraian kamu di sini...'
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white p-4 text-base leading-relaxed text-slate-900 transition-colors focus:border-sky-600 focus:outline-none sm:text-lg"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-500">
              Tidak ada soal yang tersedia.
            </div>
          )}

          {/* Bottom Navigation Bar */}
          {currentQuestion && (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" />
                Sebelumnya
              </button>

              <button
                type="button"
                onClick={() => toggleRaguRagu(currentQuestion.no)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors whitespace-nowrap ${
                  raguRagu[currentQuestion.no]
                    ? 'border-amber-500 bg-amber-400 text-amber-950'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <Flag className="h-4 w-4" />
                {raguRagu[currentQuestion.no] ? 'Batal Ragu-Ragu' : 'Ragu-Ragu'}
              </button>

              {currentIndex < orderedQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((prev) =>
                      Math.min(orderedQuestions.length - 1, prev + 1)
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-sky-700 whitespace-nowrap"
                >
                  Berikutnya
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                >
                  <Send className="h-4 w-4" />
                  Selesai Ujian
                </button>
              )}
            </div>
          )}
        </section>

        {/* Right Zone: Question Navigator Panel (~30%) */}
        <aside className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Daftar Nomor Soal</h2>
            <p className="mt-1 text-xs text-slate-500">
              Ketuk nomor di bawah untuk berpindah soal dengan cepat.
            </p>

            {/* Progress text */}
            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-600 tabular-nums">
              <span className="text-emerald-700">{summaryCounts.answered} Dijawab</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700">{summaryCounts.doubtful} Ragu</span>
              <span aria-hidden="true">·</span>
              <span>{summaryCounts.unanswered} Belum</span>
            </div>

            {/* Number Grid */}
            <div className="mt-4 grid grid-cols-5 gap-2.5 sm:grid-cols-6 lg:grid-cols-5">
              {orderedQuestions.map((q, idx) => {
                const answered = isQuestionAnswered(q, answers[q.no]);
                const isDoubt = Boolean(raguRagu[q.no]);
                const isCurrent = idx === currentIndex;

                let styleClass = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
                if (isDoubt) {
                  styleClass = 'border-amber-500 bg-amber-400 text-amber-950';
                } else if (answered) {
                  styleClass = 'border-emerald-600 bg-emerald-500 text-white';
                }

                return (
                  <button
                    key={q.no}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Soal nomor ${idx + 1}`}
                    className={`flex h-11 items-center justify-center rounded-xl border font-mono text-sm font-bold tabular-nums transition-transform ${styleClass} ${
                      isCurrent ? 'ring-2 ring-sky-600 ring-offset-2' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Color Legend */}
            <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-xs font-medium text-slate-600">
              <div className="flex items-center gap-2.5">
                <span className="h-4 w-4 rounded border border-slate-300 bg-white" />
                <span>Putih: Belum dijawab</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-4 w-4 rounded border border-emerald-600 bg-emerald-500" />
                <span>Hijau: Sudah dijawab</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-4 w-4 rounded border border-amber-500 bg-amber-400" />
                <span>Kuning: Ragu-ragu</span>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4">
            {submitError && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                {submitError}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowConfirmModal(true)}
              disabled={isSubmitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-base font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              Selesai Ujian & Kirim
            </button>
          </div>
        </aside>
      </main>

      {/* Confirmation Dialog */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-submit-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h2 id="confirm-submit-title" className="text-lg font-bold text-slate-900">
                Kirim Jawaban Ujian?
              </h2>
            </div>

            <p className="mt-3 text-base text-slate-700">
              Apakah kamu yakin sudah selesai mengerjakan semua soal?
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center text-xs">
              <div>
                <p className="font-bold text-emerald-700 text-base tabular-nums">
                  {summaryCounts.answered}
                </p>
                <p className="text-slate-600">Dijawab</p>
              </div>
              <div>
                <p className="font-bold text-amber-700 text-base tabular-nums">
                  {summaryCounts.doubtful}
                </p>
                <p className="text-slate-600">Ragu-Ragu</p>
              </div>
              <div>
                <p className="font-bold text-slate-700 text-base tabular-nums">
                  {summaryCounts.unanswered}
                </p>
                <p className="text-slate-600">Kosong</p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                onClick={handleFinalSubmit}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
              >
                Ya, Kirim Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submitting Loading Overlay */}
      {isSubmitting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="status"
          aria-live="assertive"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xl">
            <Loader2 className="mx-auto h-12 w-12 animate-spin text-sky-600" />
            <h3 className="mt-4 text-lg font-bold text-slate-900">
              Sedang Mengirim Jawaban...
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {retryStatus || 'Mohon tunggu sebentar, jangan tutup halaman ini.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
