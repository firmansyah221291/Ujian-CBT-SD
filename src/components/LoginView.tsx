import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Database,
  GraduationCap,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { AllDataResponse, ExamSettings, ExamResult, Student } from '../types';

interface LoginViewProps {
  settings: ExamSettings;
  students: Student[];
  results: ExamResult[];
  questionCount: number;
  isLoadingData: boolean;
  loadError: string | null;
  onRefreshData: () => void;
  onOpenServerModal: () => void;
  onStudentLogin: (student: Student) => void;
  onTeacherLogin: () => void;
}

const LOGIN_ILLUSTRATION =
  '/src/assets/images/login_hero_illustration_1795944659954.jpg';

export const LoginView: React.FC<LoginViewProps> = ({
  settings,
  students,
  results,
  questionCount,
  isLoadingData,
  loadError,
  onRefreshData,
  onOpenServerModal,
  onStudentLogin,
  onTeacherLogin,
}) => {
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [studentIdInput, setStudentIdInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const matchedStudent = useMemo(() => {
    const cleanId = studentIdInput.trim().toLowerCase();
    if (!cleanId) return null;
    return (
      students.find((s) => s.id.trim().toLowerCase() === cleanId) || null
    );
  }, [studentIdInput, students]);

  const hasSavedProgress = useMemo(() => {
    if (!matchedStudent) return false;
    const key = `cbt_progress_${matchedStudent.id}_${settings.Mata_Pelajaran}`;
    return Boolean(localStorage.getItem(key));
  }, [matchedStudent, settings.Mata_Pelajaran]);

  const alreadySubmitted = useMemo(() => {
    if (!matchedStudent) return false;
    const targetMapel = settings.Mata_Pelajaran.trim().toLowerCase();
    const targetId = matchedStudent.id.trim().toLowerCase();
    return results.some(
      (r) =>
        r.id.trim().toLowerCase() === targetId &&
        r.mapel.trim().toLowerCase() === targetMapel
    );
  }, [matchedStudent, results, settings.Mata_Pelajaran]);

  const isExamActive = settings.Status_Ujian.trim().toUpperCase() === 'AKTIF';

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isExamActive) {
      setErrorMsg(
        'Ujian saat ini sedang DITUTUP oleh Bapak/Ibu Guru. Silakan tunggu sampai ujian dibuka.'
      );
      return;
    }

    if (questionCount === 0) {
      setErrorMsg(
        'Belum ada soal yang aktif pada sesi ujian ini. Hubungi Bapak/Ibu Guru.'
      );
      return;
    }

    const cleanId = studentIdInput.trim();
    if (!cleanId) {
      setErrorMsg('Silakan ketik No. Absen atau NISN kamu terlebih dahulu.');
      return;
    }

    if (!matchedStudent) {
      setErrorMsg(
        'No. Absen / NISN tidak ditemukan. Periksa kembali nomor kamu atau tanyakan ke Bapak/Ibu Guru.'
      );
      return;
    }

    if (alreadySubmitted) {
      setErrorMsg(
        `Kamu sudah mengumpulkan jawaban untuk mata pelajaran ${settings.Mata_Pelajaran}. Jika perlu mengulang, minta izin kepada Bapak/Ibu Guru.`
      );
      return;
    }

    const cleanToken = tokenInput.trim().toUpperCase();
    const expectedToken = settings.Token_Ujian.trim().toUpperCase();
    if (!cleanToken) {
      setErrorMsg('Silakan masukkan Token Ujian dari Bapak/Ibu Guru.');
      return;
    }

    if (cleanToken !== expectedToken) {
      setErrorMsg(
        'Token Ujian belum cocok. Periksa kembali huruf dan angka token dari papan tulis atau guru.'
      );
      return;
    }

    onStudentLogin(matchedStudent);
  };

  const handleTeacherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const expectedPin = String(settings.PIN_Guru || '123456').trim();
    if (pinInput.trim() !== expectedPin) {
      setErrorMsg('PIN Guru tidak sesuai. Silakan periksa kembali PIN Anda.');
      return;
    }

    onTeacherLogin();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              CBT Kelas 4 SD
            </span>
          </div>

          <div className="hidden md:flex items-center gap-4 text-sm text-slate-500">
            <span className="truncate max-w-[260px]">{settings.Judul_Ujian}</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700 whitespace-nowrap">
              {settings.Mata_Pelajaran}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshData}
              disabled={isLoadingData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
              title="Sinkronkan data terbaru dari Spreadsheet"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingData ? 'animate-spin' : ''}`} />
              Sinkronisasi
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
          {/* Left Column: Welcome & Exam Overview */}
          <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                <span>Ujian Semester Ganjil</span>
                <span aria-hidden="true">·</span>
                <span>Kelas 4 Sekolah Dasar</span>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    isExamActive ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {isExamActive ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  {isExamActive ? 'Sesi Ujian Aktif' : 'Sesi Ujian Ditutup'}
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
                {settings.Judul_Ujian}
              </h1>

              <p className="mt-2 text-base leading-relaxed text-slate-600">
                Selamat datang di ruang ujian digital. Pastikan kamu membaca setiap soal dengan teliti, pilih jawaban yang paling tepat, dan kerjakan dengan jujur.
              </p>

              {/* Clean Metric Strip */}
              <div className="mt-6 grid grid-cols-3 gap-4 border-y border-slate-100 py-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <BookOpen className="h-3.5 w-3.5 text-sky-600" />
                    Mata Pelajaran
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900 truncate">
                    {settings.Mata_Pelajaran}
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-sky-600" />
                    Waktu Ujian
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {settings.Durasi_Menit} Menit
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <CheckCircle2 className="h-3.5 w-3.5 text-sky-600" />
                    Jumlah Soal
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {questionCount} Butir Soal
                  </p>
                </div>
              </div>
            </div>

            {/* Illustration */}
            <div className="mt-6 overflow-hidden rounded-xl border border-slate-100 bg-sky-50">
              {!imgFailed ? (
                <img
                  src={LOGIN_ILLUSTRATION}
                  alt="Ilustrasi siswa kelas 4 SD mengerjakan ujian digital bersama dengan ceria"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-56 w-full object-cover sm:h-64"
                />
              ) : (
                <div className="flex h-56 w-full flex-col items-center justify-center bg-gradient-to-br from-sky-100 to-white p-6 text-center sm:h-64">
                  <GraduationCap className="h-12 w-12 text-sky-600" />
                  <p className="mt-2 text-sm font-semibold text-sky-900">
                    Ruang Ujian CBT Kelas 4 SD
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Right Column: Login Card */}
          <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-5">
            <div>
              {/* Role Switcher */}
              <div
                className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
                role="tablist"
                aria-label="Pilih peran masuk"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === 'student'}
                  onClick={() => {
                    setRole('student');
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                    role === 'student'
                      ? 'bg-white text-sky-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  Login Siswa
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === 'teacher'}
                  onClick={() => {
                    setRole('teacher');
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                    role === 'teacher'
                      ? 'bg-white text-sky-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Login Guru
                </button>
              </div>

              {loadError && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div className="space-y-1">
                    <p className="font-semibold">Koneksi Spreadsheet Terganggu</p>
                    <p className="text-xs text-red-800">{loadError}</p>
                  </div>
                </div>
              )}

              {role === 'student' ? (
                <form onSubmit={handleStudentSubmit} className="mt-6 space-y-5">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">
                      Masuk Ruang Ujian
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Ketik No. Absen atau NISN kamu, lalu periksa namamu di bawah.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="student-id"
                      className="mb-1.5 block text-sm font-semibold text-slate-800"
                    >
                      No. Absen / NISN
                    </label>
                    <input
                      id="student-id"
                      type="text"
                      inputMode="text"
                      autoComplete="off"
                      value={studentIdInput}
                      onChange={(e) => {
                        setStudentIdInput(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder="Contoh: 01 atau 0145678901"
                      className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 font-mono text-base font-semibold text-slate-900 transition-colors focus:border-sky-600 focus:outline-none"
                    />

                    {/* Auto Preview Nama Siswa */}
                    {studentIdInput.trim().length > 0 && (
                      <div
                        className={`mt-2.5 flex items-center gap-3 rounded-xl border p-3 text-sm transition-colors ${
                          matchedStudent
                            ? 'border-sky-200 bg-sky-50 text-sky-950'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {matchedStudent ? (
                          <>
                            <UserCheck className="h-5 w-5 shrink-0 text-sky-600" />
                            <div className="min-w-0">
                              <p className="font-bold truncate">
                                Halo, {matchedStudent.nama}!
                              </p>
                              <p className="text-xs text-sky-800">
                                Kelas {matchedStudent.kelas} · ID {matchedStudent.id}
                              </p>
                            </div>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-4 w-4 shrink-0 text-slate-400" />
                            <span className="text-xs">
                              {isLoadingData
                                ? 'Memuat daftar siswa dari server...'
                                : 'Nomor belum cocok dengan daftar siswa terdaftar.'}
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="exam-token"
                      className="mb-1.5 block text-sm font-semibold text-slate-800"
                    >
                      Token Ujian
                    </label>
                    <input
                      id="exam-token"
                      type="text"
                      autoComplete="off"
                      value={tokenInput}
                      onChange={(e) => {
                        setTokenInput(e.target.value.toUpperCase());
                        setErrorMsg(null);
                      }}
                      placeholder="Masukkan Token dari Guru"
                      className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 font-mono text-base font-bold uppercase tracking-wider text-slate-900 transition-colors focus:border-sky-600 focus:outline-none"
                    />
                  </div>

                  {errorMsg && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoadingData}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 text-base font-bold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
                  >
                    {hasSavedProgress ? 'Lanjutkan Mengerjakan Ujian' : 'Mulai Kerjakan Ujian'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleTeacherSubmit} className="mt-6 space-y-5">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">
                      Panel Kontrol Guru
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Masukkan PIN Guru untuk mengatur sesi ujian, bank soal, data siswa, dan memantau nilai.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="teacher-pin"
                      className="mb-1.5 block text-sm font-semibold text-slate-800"
                    >
                      PIN Guru
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="teacher-pin"
                        type="password"
                        autoComplete="off"
                        value={pinInput}
                        onChange={(e) => {
                          setPinInput(e.target.value);
                          setErrorMsg(null);
                        }}
                        placeholder="Masukkan PIN Guru (default: 123456)"
                        className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 font-mono text-base font-semibold text-slate-900 transition-colors focus:border-sky-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 text-base font-bold text-white transition-colors hover:bg-sky-700"
                  >
                    Masuk Dashboard Guru
                  </button>
                </form>
              )}
            </div>

            <div className="mt-6 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onOpenServerModal}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
              >
                <Database className="h-4 w-4 text-sky-600" />
                Ganti Link Server Spreadsheet & Tes Koneksi
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
