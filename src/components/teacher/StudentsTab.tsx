import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { Student } from '../../types';
import { saveStudents } from '../../services/gasApi';

interface StudentsTabProps {
  students: Student[];
  onStudentsUpdated: (next: Student[]) => void;
}

function parseBulkStudentText(rawText: string): Student[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parsed: Student[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Support Tab (Excel/Google Sheets paste), Semicolon, or Comma
    let parts: string[] = [];
    if (line.includes('\t')) {
      parts = line.split('\t');
    } else if (line.includes(';')) {
      parts = line.split(';');
    } else {
      parts = line.split(',');
    }

    const clean = parts.map((p) => p.replace(/^"|"$/g, '').trim());
    if (clean.length < 2) continue;

    // Skip header row if detected
    const firstLower = clean[0].toLowerCase();
    if (
      i === 0 &&
      (firstLower === 'id' ||
        firstLower.includes('absen') ||
        firstLower.includes('nisn') ||
        firstLower.includes('no'))
    ) {
      continue;
    }

    parsed.push({
      id: clean[0],
      nama: clean[1],
      kelas: clean[2] || '4A',
    });
  }

  return parsed;
}

export const StudentsTab: React.FC<StudentsTabProps> = ({
  students,
  onStudentsUpdated,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');

  // Single Student Add
  const [newId, setNewId] = useState('');
  const [newNama, setNewNama] = useState('');
  const [newKelas, setNewKelas] = useState('4A');

  // Bulk Import State
  const [bulkText, setBulkText] = useState('');
  const [bulkMode, setBulkMode] = useState<'replace' | 'append'>('replace');

  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; msg: string } | null>(null);

  const uniqueClasses = useMemo(() => {
    const set = new Set(students.map((s) => s.kelas).filter(Boolean));
    return Array.from(set).sort();
  }, [students]);

  const parsedBulkPreview = useMemo(() => parseBulkStudentText(bulkText), [bulkText]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      const matchClass = classFilter === 'ALL' || s.kelas === classFilter;
      const matchSearch =
        !q ||
        s.id.toLowerCase().includes(q) ||
        s.nama.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q);
      return matchClass && matchSearch;
    });
  }, [classFilter, searchTerm, students]);

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (!newId.trim() || !newNama.trim()) {
      setStatusMsg({ ok: false, msg: 'No. Absen/NISN dan Nama Lengkap wajib diisi.' });
      return;
    }

    if (
      students.some(
        (s) => s.id.trim().toLowerCase() === newId.trim().toLowerCase()
      )
    ) {
      setStatusMsg({
        ok: false,
        msg: `ID siswa "${newId.trim()}" sudah terdaftar di daftar.`,
      });
      return;
    }

    const updated = [
      ...students,
      { id: newId.trim(), nama: newNama.trim(), kelas: newKelas.trim() || '4A' },
    ];
    onStudentsUpdated(updated);
    setNewId('');
    setNewNama('');
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setBulkText(text);
    };
    reader.readAsText(file);
  };

  const handleApplyBulk = () => {
    if (parsedBulkPreview.length === 0) return;
    setStatusMsg(null);

    if (bulkMode === 'replace') {
      onStudentsUpdated(parsedBulkPreview);
    } else {
      const existingIds = new Set(students.map((s) => s.id.toLowerCase()));
      const additions = parsedBulkPreview.filter(
        (s) => !existingIds.has(s.id.toLowerCase())
      );
      onStudentsUpdated([...students, ...additions]);
    }
    setBulkText('');
    setStatusMsg({
      ok: true,
      msg: `${parsedBulkPreview.length} data siswa berhasil diterapkan ke tabel lokal. Klik "Simpan Data Siswa ke Spreadsheet" untuk menyinkronkan ke server.`,
    });
  };

  const handleSaveToSpreadsheet = async () => {
    setIsSaving(true);
    setStatusMsg(null);
    try {
      await saveStudents(students);
      setStatusMsg({
        ok: true,
        msg: `Berhasil menyimpan ${students.length} data siswa ke Google Spreadsheet.`,
      });
    } catch (err) {
      setStatusMsg({
        ok: false,
        msg:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan data siswa ke Google Spreadsheet.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Bulk Copy-Paste / CSV Importer */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Impor Massal 100 Siswa (Copy-Paste Excel / Upload CSV)
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Salin 3 kolom langsung dari Excel/Google Sheets (urutan: <strong>No. Absen/NISN</strong>, <strong>Nama Lengkap</strong>, <strong>Kelas</strong>) lalu tempel di bawah ini.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap">
            <Upload className="h-4 w-4" />
            Upload File CSV
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>
        </div>

        <textarea
          rows={5}
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder={`Contoh tempel dari Excel atau ketik manual:\n01\tAhmad Fauzan\t4A\n02\tSiti Aisyah\t4A\n03\tBudi Santoso\t4B`}
          className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 font-mono text-xs text-slate-800 focus:border-sky-600 focus:bg-white focus:outline-none"
        />

        {parsedBulkPreview.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 p-3.5">
            <div className="text-xs font-semibold text-sky-900 tabular-nums">
              Terdeteksi <strong>{parsedBulkPreview.length} siswa</strong> siap diimpor (contoh pertama: {parsedBulkPreview[0].id} — {parsedBulkPreview[0].nama} — {parsedBulkPreview[0].kelas}).
            </div>

            <div className="flex items-center gap-2">
              <select
                value={bulkMode}
                onChange={(e) => setBulkMode(e.target.value as 'replace' | 'append')}
                className="h-9 rounded-lg border border-sky-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
              >
                <option value="replace">Ganti Seluruh Daftar</option>
                <option value="append">Tambahkan ke Daftar</option>
              </select>
              <button
                type="button"
                onClick={handleApplyBulk}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-700"
              >
                Terapkan ({parsedBulkPreview.length} Siswa)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Single Student + Save Action */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-sky-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900 tabular-nums">
                Daftar Siswa Terdaftar ({students.length} Siswa)
              </h3>
              <p className="text-xs text-slate-500">
                Pastikan klik Simpan Data Siswa ke Spreadsheet setelah mengubah daftar.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveToSpreadsheet}
            disabled={isSaving}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {isSaving ? 'Menyimpan...' : 'Simpan Data Siswa ke Spreadsheet'}
          </button>
        </div>

        {statusMsg && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
              statusMsg.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {statusMsg.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{statusMsg.msg}</span>
          </div>
        )}

        {/* Quick Add Single Student */}
        <form
          onSubmit={handleAddSingle}
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              No. Absen / NISN
            </label>
            <input
              type="text"
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              placeholder="Contoh: 01"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Lengkap Siswa
            </label>
            <input
              type="text"
              value={newNama}
              onChange={(e) => setNewNama(e.target.value)}
              placeholder="Contoh: Raisa Putri"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Kelas
            </label>
            <input
              type="text"
              value={newKelas}
              onChange={(e) => setNewKelas(e.target.value)}
              placeholder="4A"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-700"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </div>
        </form>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama atau No. Absen / NISN..."
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-sky-600 focus:outline-none"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Semua Kelas ({students.length})</option>
            {uniqueClasses.map((cls) => (
              <option key={cls} value={cls}>
                Kelas {cls}
              </option>
            ))}
          </select>
        </div>

        {/* Students Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="w-16 px-4 py-3">No</th>
                <th className="w-40 px-4 py-3">No. Absen / NISN</th>
                <th className="px-4 py-3">Nama Lengkap</th>
                <th className="w-28 px-4 py-3">Kelas</th>
                <th className="w-24 px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada data siswa yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s, idx) => (
                  <tr key={`${s.id}-${idx}`} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-bold text-slate-800 tabular-nums">
                      {s.id}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{s.nama}</td>
                    <td className="px-4 py-2.5 text-slate-700">{s.kelas}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onStudentsUpdated(students.filter((st) => st.id !== s.id))
                        }
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
