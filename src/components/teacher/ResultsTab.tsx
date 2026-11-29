import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { ExamResult, RawQuestion } from '../../types';
import { parseQuestionKunci } from '../../utils/questionParser';
import { parseDetailJawaban } from '../../utils/scoring';
import { updateManualScore } from '../../services/gasApi';

interface ResultsTabProps {
  results: ExamResult[];
  questions: RawQuestion[];
  isRefreshing: boolean;
  onRefresh: () => Promise<void>;
  onResultUpdated: (rowIndex: number, nilaiAkhir: number, statusKoreksi: string) => void;
}

export const ResultsTab: React.FC<ResultsTabProps> = ({
  results,
  questions,
  isRefreshing,
  onRefresh,
  onResultUpdated,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [autoRefresh, setAutoRefresh] = useState(false);

  // Essay Grading Modal State
  const [selectedResult, setSelectedResult] = useState<ExamResult | null>(null);
  const [essayScores, setEssayScores] = useState<Record<number, number>>({});
  const [isSavingScore, setIsSavingScore] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      onRefresh();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, onRefresh]);

  const uniqueClasses = useMemo(() => {
    const set = new Set(results.map((r) => r.kelas).filter(Boolean));
    return Array.from(set).sort();
  }, [results]);

  const filteredResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return results.filter((r) => {
      const matchClass = classFilter === 'ALL' || r.kelas === classFilter;
      const matchSearch =
        !q ||
        r.nama.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.mapel.toLowerCase().includes(q);
      return matchClass && matchSearch;
    });
  }, [classFilter, results, searchTerm]);

  const openGradingModal = (res: ExamResult) => {
    setSelectedResult(res);
    setModalError(null);
    const parsed = parseDetailJawaban(res.detailJawaban, questions);
    const initialScores: Record<number, number> = {};
    if (parsed) {
      for (const item of parsed.items) {
        if (item.tipe === 'URAIAN') {
          initialScores[item.no] = item.manualScore ?? 0;
        }
      }
    }
    setEssayScores(initialScores);
  };

  const selectedDetail = useMemo(
    () =>
      selectedResult
        ? parseDetailJawaban(selectedResult.detailJawaban, questions)
        : null,
    [questions, selectedResult]
  );

  const calculatedFinalScore = useMemo(() => {
    if (!selectedResult) return 0;
    if (!selectedDetail) return selectedResult.nilaiAkhir;

    const { rawObjektifEarned, totalBobot } = selectedDetail.summary;
    const essayItems = selectedDetail.items.filter((i) => i.tipe === 'URAIAN');
    if (essayItems.length === 0) return selectedResult.skorOtomatis;

    let uraianEarned = 0;
    for (const item of essayItems) {
      const val = Number(essayScores[item.no]) || 0;
      uraianEarned += Math.min(Math.max(0, val), item.maxBobot);
    }

    const denom = totalBobot > 0 ? totalBobot : 100;
    return Math.round(((rawObjektifEarned + uraianEarned) / denom) * 100 * 10) / 10;
  }, [essayScores, selectedDetail, selectedResult]);

  const handleSaveEssayGrade = async () => {
    if (!selectedResult) return;
    if (selectedResult.rowIndex === undefined) {
      setModalError('Row index pada Spreadsheet tidak ditemukan untuk baris ini.');
      return;
    }

    setIsSavingScore(true);
    setModalError(null);

    try {
      await updateManualScore(selectedResult.rowIndex, calculatedFinalScore, 'Selesai');
      onResultUpdated(selectedResult.rowIndex, calculatedFinalScore, 'Selesai');
      setSelectedResult(null);
      await onRefresh();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Gagal menyimpan nilai akhir ke Spreadsheet.'
      );
    } finally {
      setIsSavingScore(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Waktu Submit',
      'No. Absen / NISN',
      'Nama Siswa',
      'Kelas',
      'Mata Pelajaran',
      'Jumlah Benar',
      'Jumlah Salah',
      'Skor Otomatis',
      'Nilai Akhir',
      'Status Koreksi',
      'Jawaban Per Soal',
    ];
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const rows = filteredResults.map((r) => [
      r.waktu,
      r.id,
      r.nama,
      r.kelas,
      r.mapel,
      r.jumlahBenar ?? '',
      r.jumlahSalah ?? '',
      r.skorOtomatis,
      r.nilaiAkhir,
      r.statusKoreksi,
      Array.isArray(r.jawabanPerSoal)
        ? r.jawabanPerSoal.join(' ; ')
        : r.jawabanPerSoal ?? '',
    ]);

    const csvContent =
      '\uFEFF' +
      [headers.map(escapeCell).join(','), ...rows.map((row) => row.map(escapeCell).join(','))].join(
        '\r\n'
      );

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Rekap_Nilai_CBT_Kelas4_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const questionMap = useMemo(
    () => new Map(questions.map((q) => [q.no, q])),
    [questions]
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Monitoring Nilai Real-Time ({filteredResults.length} Pengumpulan)
            </h2>
            <p className="text-xs text-slate-500">
              Pantau siswa yang sudah mengumpulkan ujian dan lakukan koreksi soal uraian jika ada.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="h-4 w-4 accent-sky-600"
              />
              Auto-Refresh 15d
            </label>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh Data
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredResults.length === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Export Excel / CSV
            </button>
          </div>
        </div>

        {/* Search & Class Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama siswa, ID, atau mapel..."
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-sky-600 focus:outline-none"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Semua Kelas ({results.length})</option>
            {uniqueClasses.map((cls) => (
              <option key={cls} value={cls}>
                Kelas {cls}
              </option>
            ))}
          </select>
        </div>

        {/* Results Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">ID / NISN</th>
                <th className="px-4 py-3">Nama Siswa</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Mapel</th>
                <th className="px-4 py-3 text-center">Benar / Salah</th>
                <th className="px-4 py-3 text-right">Skor Otomatis</th>
                <th className="px-4 py-3 text-right">Nilai Akhir</th>
                <th className="px-4 py-3">Status Koreksi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                    Belum ada siswa yang mengumpulkan ujian.
                  </td>
                </tr>
              ) : (
                filteredResults.map((r, idx) => {
                  const needsManual =
                    r.statusKoreksi.toLowerCase().includes('menunggu') ||
                    r.statusKoreksi.toLowerCase().includes('uraian');
                  return (
                    <tr key={`${r.id}-${r.waktu}-${idx}`} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {r.waktu || '-'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-slate-800 tabular-nums">
                        {r.id}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.nama}</td>
                      <td className="px-4 py-3 text-slate-700">{r.kelas}</td>
                      <td className="px-4 py-3 text-slate-700">{r.mapel}</td>
                      <td className="px-4 py-3 text-center font-mono text-xs tabular-nums whitespace-nowrap">
                        {r.jumlahBenar !== undefined && r.jumlahSalah !== undefined ? (
                          <span>
                            <span className="font-bold text-emerald-700">{r.jumlahBenar}B</span>
                            <span className="mx-1 text-slate-400">/</span>
                            <span className="font-bold text-red-700">{r.jumlahSalah}S</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-700 tabular-nums">
                        {r.skorOtomatis}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-base font-bold text-sky-700 tabular-nums">
                        {r.nilaiAkhir}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            needsManual ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {needsManual ? (
                            <AlertCircle className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {r.statusKoreksi}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openGradingModal(r)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                            needsManual
                              ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {needsManual ? (
                            <>
                              <ClipboardCheck className="h-3.5 w-3.5" />
                              Koreksi Uraian
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              Lihat Detail
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Koreksi Uraian & Detail Jawaban */}
      {selectedResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Koreksi & Detail Jawaban — {selectedResult.nama}
                </h3>
                <p className="text-xs text-slate-500">
                  Kelas {selectedResult.kelas} · ID {selectedResult.id} · {selectedResult.mapel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedResult(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {selectedDetail ? (
                <>
                  {/* Score Summary Strip */}
                  <div className="grid grid-cols-3 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Skor Objektif</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {selectedDetail.summary.rawObjektifEarned} /{' '}
                        {selectedDetail.summary.rawObjektifMax}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Bobot Uraian</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {selectedDetail.summary.rawUraianMax}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Nilai Akhir (Skala 0–100)
                      </p>
                      <p className="mt-1 font-mono text-xl font-extrabold text-sky-700 tabular-nums">
                        {calculatedFinalScore}
                      </p>
                    </div>
                  </div>

                  {/* Essay Questions Section */}
                  {selectedDetail.items.some((i) => i.tipe === 'URAIAN') && (
                    <div className="space-y-4">
                      <h4 className="text-sm font-bold text-slate-900">
                        Jawaban Soal Uraian (Koreksi Guru)
                      </h4>
                      {selectedDetail.items
                        .filter((i) => i.tipe === 'URAIAN')
                        .map((item) => {
                          const rawQ = questionMap.get(item.no);
                          const rubric = rawQ ? parseQuestionKunci(rawQ).rubric : '';

                          return (
                            <div
                              key={item.no}
                              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <p className="text-sm font-bold text-slate-900">
                                  No. {item.no}: {item.pertanyaan}
                                </p>
                                <span className="shrink-0 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                                  Maks. {item.maxBobot}
                                </span>
                              </div>

                              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm text-slate-800 whitespace-pre-line">
                                <span className="block text-xs font-semibold text-slate-500 mb-1">
                                  Jawaban Siswa:
                                </span>
                                {typeof item.studentAnswer === 'string' &&
                                item.studentAnswer.trim()
                                  ? item.studentAnswer
                                  : '(Tidak dijawab oleh siswa)'}
                              </div>

                              {rubric && (
                                <p className="text-xs text-slate-600">
                                  <strong>Pedoman Guru:</strong> {rubric}
                                </p>
                              )}

                              <div className="flex items-center gap-3 pt-1">
                                <label className="text-xs font-bold text-slate-800">
                                  Input Skor Uraian (0 – {item.maxBobot}):
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={item.maxBobot}
                                  step={0.5}
                                  value={essayScores[item.no] ?? 0}
                                  onChange={(e) =>
                                    setEssayScores((prev) => ({
                                      ...prev,
                                      [item.no]: Number(e.target.value),
                                    }))
                                  }
                                  className="h-10 w-28 rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                                />
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}

                  {/* Objective Questions Summary */}
                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-slate-900">
                      Ringkasan Jawaban Soal Objektif
                    </h4>
                    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                      {selectedDetail.items
                        .filter((i) => i.tipe !== 'URAIAN')
                        .map((item) => (
                          <div
                            key={item.no}
                            className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-mono font-bold text-slate-700">
                                #{item.no}
                              </span>{' '}
                              <span className="text-slate-700 truncate">
                                {item.pertanyaan}
                              </span>
                            </div>
                            <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                              {item.earnedBobot} / {item.maxBobot}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                  Detail jawaban tidak tersedia dalam format terstruktur. Skor otomatis tercatat:{' '}
                  <strong>{selectedResult.skorOtomatis}</strong>.
                </div>
              )}

              {modalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                  {modalError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedResult(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              {selectedDetail?.items.some((i) => i.tipe === 'URAIAN') && (
                <button
                  type="button"
                  onClick={handleSaveEssayGrade}
                  disabled={isSavingScore}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isSavingScore ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {isSavingScore ? 'Menyimpan...' : 'Simpan Nilai Akhir'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
