import React, { useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Database,
  Dices,
  GraduationCap,
  Loader2,
  LogOut,
  Save,
  Settings,
  Users,
} from 'lucide-react';
import type { ExamResult, ExamSettings, RawQuestion, Student } from '../types';
import { saveSettings } from '../services/gasApi';
import { QuestionBankTab } from './teacher/QuestionBankTab';
import { StudentsTab } from './teacher/StudentsTab';
import { ResultsTab } from './teacher/ResultsTab';

interface TeacherDashboardProps {
  settings: ExamSettings;
  students: Student[];
  questions: RawQuestion[];
  results: ExamResult[];
  isRefreshing: boolean;
  onRefreshData: () => Promise<void>;
  onOpenServerModal: () => void;
  onSettingsUpdated: (next: ExamSettings) => void;
  onQuestionsUpdated: (next: RawQuestion[]) => void;
  onStudentsUpdated: (next: Student[]) => void;
  onResultUpdated: (rowIndex: number, nilaiAkhir: number, statusKoreksi: string) => void;
  onLogout: () => void;
}

type TeacherTab = 'settings' | 'questions' | 'students' | 'results';

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  settings,
  students,
  questions,
  results,
  isRefreshing,
  onRefreshData,
  onOpenServerModal,
  onSettingsUpdated,
  onQuestionsUpdated,
  onStudentsUpdated,
  onResultUpdated,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<TeacherTab>('settings');
  const [formSettings, setFormSettings] = useState<ExamSettings>(settings);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);

  const handleGenerateToken = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let token = '';
    for (let i = 0; i < 6; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormSettings((prev) => ({ ...prev, Token_Ujian: token }));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsFeedback(null);

    try {
      await saveSettings(formSettings);
      onSettingsUpdated(formSettings);
      setSettingsFeedback({
        ok: true,
        msg: 'Pengaturan sesi ujian berhasil disimpan ke Google Spreadsheet.',
      });
    } catch (err) {
      setSettingsFeedback({
        ok: false,
        msg:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan pengaturan ke Spreadsheet.',
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const submittedCount = results.filter(
    (r) => r.mapel.trim().toLowerCase() === settings.Mata_Pelajaran.trim().toLowerCase()
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Panel Guru CBT
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pengaturan Sesi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('questions')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'questions'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bank Soal ({questions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'students'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Data Siswa ({students.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('results')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'results'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hasil & Koreksi ({results.length})
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </div>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="flex overflow-x-auto border-t border-slate-100 px-4 py-2 gap-1.5 md:hidden">
          {[
            { id: 'settings', label: 'Pengaturan', icon: Settings },
            { id: 'questions', label: `Bank Soal (${questions.length})`, icon: BookOpen },
            { id: 'students', label: `Siswa (${students.length})`, icon: Users },
            { id: 'results', label: `Hasil (${results.length})`, icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as TeacherTab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                  active ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {activeTab === 'settings' && (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Siswa Terdaftar
                </p>
                <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900 tabular-nums">
                  {students.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">Kapasitas target 100 siswa simultan</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Soal Aktif
                </p>
                <p className="mt-2 font-mono text-3xl font-extrabold text-sky-700 tabular-nums">
                  {questions.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">Mendukung 7 bentuk soal AKM</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Siswa Sudah Submit
                </p>
                <p className="mt-2 font-mono text-3xl font-extrabold text-emerald-700 tabular-nums">
                  {submittedCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Pada mapel {settings.Mata_Pelajaran}
                </p>
              </div>
            </div>

            {/* Settings Form */}
            <form
              onSubmit={handleSaveSettings}
              className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Pengaturan Sesi Ujian
                  </h2>
                  <p className="text-sm text-slate-500">
                    Atur identitas ujian, token masuk siswa, timer, dan status buka/tutup ujian.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenServerModal}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Database className="h-4 w-4 text-sky-600" />
                  Ganti Link Server Spreadsheet
                </button>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                    Judul Ujian
                  </label>
                  <input
                    type="text"
                    value={formSettings.Judul_Ujian}
                    onChange={(e) =>
                      setFormSettings((prev) => ({ ...prev, Judul_Ujian: e.target.value }))
                    }
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                    Mata Pelajaran
                  </label>
                  <input
                    type="text"
                    value={formSettings.Mata_Pelajaran}
                    onChange={(e) =>
                      setFormSettings((prev) => ({
                        ...prev,
                        Mata_Pelajaran: e.target.value,
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                    Token Ujian
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={formSettings.Token_Ujian}
                      onChange={(e) =>
                        setFormSettings((prev) => ({
                          ...prev,
                          Token_Ujian: e.target.value.toUpperCase(),
                        }))
                      }
                      className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-base font-bold uppercase tracking-wider text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateToken}
                      className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 text-xs font-bold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
                    >
                      <Dices className="h-4 w-4" />
                      Acak Token Baru
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                    Durasi Timer (Menit)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={formSettings.Durasi_Menit}
                    onChange={(e) =>
                      setFormSettings((prev) => ({
                        ...prev,
                        Durasi_Menit: Number(e.target.value),
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                    Acak Urutan Soal
                  </label>
                  <select
                    value={String(formSettings.Acak_Soal).toUpperCase()}
                    onChange={(e) =>
                      setFormSettings((prev) => ({ ...prev, Acak_Soal: e.target.value }))
                    }
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                  >
                    <option value="YA">YA (Acak Urutan Soal per Siswa)</option>
                    <option value="TIDAK">TIDAK (Urut Sesuai Nomor Bank Soal)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                    Status Ujian
                  </label>
                  <select
                    value={String(formSettings.Status_Ujian).toUpperCase()}
                    onChange={(e) =>
                      setFormSettings((prev) => ({ ...prev, Status_Ujian: e.target.value }))
                    }
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                  >
                    <option value="AKTIF">AKTIF (Siswa Dapat Masuk & Mengerjakan)</option>
                    <option value="DITUTUP">DITUTUP (Akses Login Siswa Dikunci)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-800">
                    PIN Guru (Akses Dashboard)
                  </label>
                  <input
                    type="text"
                    value={formSettings.PIN_Guru}
                    onChange={(e) =>
                      setFormSettings((prev) => ({ ...prev, PIN_Guru: e.target.value }))
                    }
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>
              </div>

              {settingsFeedback && (
                <div
                  className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
                    settingsFeedback.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {settingsFeedback.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  )}
                  <span>{settingsFeedback.msg}</span>
                </div>
              )}

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-sky-600 px-6 text-sm font-bold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
                >
                  {isSavingSettings ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {isSavingSettings
                    ? 'Menyimpan Pengaturan...'
                    : 'Simpan Pengaturan ke Spreadsheet'}
                </button>
              </div>
            </form>
          </div>
        )}

        {activeTab === 'questions' && (
          <QuestionBankTab
            questions={questions}
            defaultSubject={settings.Mata_Pelajaran}
            onQuestionsUpdated={onQuestionsUpdated}
          />
        )}

        {activeTab === 'students' && (
          <StudentsTab students={students} onStudentsUpdated={onStudentsUpdated} />
        )}

        {activeTab === 'results' && (
          <ResultsTab
            results={results}
            questions={questions}
            isRefreshing={isRefreshing}
            onRefresh={onRefreshData}
            onResultUpdated={onResultUpdated}
          />
        )}
      </main>
    </div>
  );
};
