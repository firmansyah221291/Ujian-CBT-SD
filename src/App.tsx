/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { LoginView } from './components/LoginView';
import { StudentExamView } from './components/StudentExamView';
import { TeacherDashboard } from './components/TeacherDashboard';
import { ServerConfigModal } from './components/ServerConfigModal';
import { fetchAllData } from './services/gasApi';
import type {
  AllDataResponse,
  ExamResult,
  ExamSettings,
  RawQuestion,
  Student,
} from './types';

const FALLBACK_SETTINGS: ExamSettings = {
  Judul_Ujian: 'Ujian Semester Ganjil Kelas 4 SD',
  Mata_Pelajaran: 'Matematika',
  Token_Ujian: 'SD42026',
  Durasi_Menit: 60,
  Acak_Soal: 'TIDAK',
  Status_Ujian: 'AKTIF',
  PIN_Guru: '123456',
};

type AppView = 'login' | 'student_exam' | 'teacher_dashboard';

export default function App() {
  const [view, setView] = useState<AppView>('login');
  const [settings, setSettings] = useState<ExamSettings>(FALLBACK_SETTINGS);
  const [students, setStudents] = useState<Student[]>([]);
  const [questions, setQuestions] = useState<RawQuestion[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);

  const [activeStudent, setActiveStudent] = useState<Student | null>(null);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showServerModal, setShowServerModal] = useState<boolean>(false);

  const applyServerData = useCallback((data: AllDataResponse) => {
    setSettings(data.settings);
    setStudents(data.students);
    setQuestions(data.questions);
    setResults(data.results);
    setLoadError(null);
  }, []);

  const syncFromServer = useCallback(async () => {
    setIsLoadingData(true);
    setLoadError(null);
    try {
      const data = await fetchAllData();
      applyServerData(data);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Tidak dapat terhubung ke server Google Spreadsheet.';
      setLoadError(msg);
    } finally {
      setIsLoadingData(false);
    }
  }, [applyServerData]);

  useEffect(() => {
    syncFromServer();
  }, [syncFromServer]);

  const handleStudentLogin = (student: Student) => {
    setActiveStudent(student);
    setView('student_exam');
  };

  const handleFinishStudentExam = () => {
    setActiveStudent(null);
    setView('login');
    syncFromServer();
  };

  const handleResultUpdated = (
    rowIndex: number,
    nilaiAkhir: number,
    statusKoreksi: string
  ) => {
    setResults((prev) =>
      prev.map((r) =>
        r.rowIndex === rowIndex ? { ...r, nilaiAkhir, statusKoreksi } : r
      )
    );
  };

  return (
    <>
      {view === 'login' && (
        <LoginView
          settings={settings}
          students={students}
          results={results}
          questionCount={questions.length}
          isLoadingData={isLoadingData}
          loadError={loadError}
          onRefreshData={syncFromServer}
          onOpenServerModal={() => setShowServerModal(true)}
          onStudentLogin={handleStudentLogin}
          onTeacherLogin={() => setView('teacher_dashboard')}
        />
      )}

      {view === 'student_exam' && activeStudent && (
        <StudentExamView
          student={activeStudent}
          settings={settings}
          questions={questions}
          onFinishToHome={handleFinishStudentExam}
        />
      )}

      {view === 'teacher_dashboard' && (
        <TeacherDashboard
          settings={settings}
          students={students}
          questions={questions}
          results={results}
          isRefreshing={isLoadingData}
          onRefreshData={syncFromServer}
          onOpenServerModal={() => setShowServerModal(true)}
          onSettingsUpdated={setSettings}
          onQuestionsUpdated={setQuestions}
          onStudentsUpdated={setStudents}
          onResultUpdated={handleResultUpdated}
          onLogout={() => {
            setView('login');
            syncFromServer();
          }}
        />
      )}

      <ServerConfigModal
        isOpen={showServerModal}
        onClose={() => setShowServerModal(false)}
        onSyncSuccess={applyServerData}
      />
    </>
  );
}
