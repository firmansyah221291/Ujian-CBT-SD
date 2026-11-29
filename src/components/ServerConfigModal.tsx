import React, { useState } from 'react';
import { CheckCircle2, Database, RefreshCw, RotateCcw, X, AlertCircle } from 'lucide-react';
import {
  fetchAllData,
  getGasServerUrl,
  resetGasServerUrl,
  setGasServerUrl,
} from '../services/gasApi';
import type { AllDataResponse } from '../types';

interface ServerConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSyncSuccess: (data: AllDataResponse) => void;
}

export const ServerConfigModal: React.FC<ServerConfigModalProps> = ({
  isOpen,
  onClose,
  onSyncSuccess,
}) => {
  const [urlInput, setUrlInput] = useState<string>(() => getGasServerUrl());
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  if (!isOpen) return null;

  const handleResetDefault = () => {
    const def = resetGasServerUrl();
    setUrlInput(def);
    setTestResult(null);
  };

  const handleTestAndSync = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setTestResult({
        ok: false,
        message: 'URL Server Google Apps Script tidak boleh kosong.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      setGasServerUrl(trimmed);
      const data = await fetchAllData(trimmed);
      onSyncSuccess(data);
      setTestResult({
        ok: true,
        message: `Terhubung! Ujian "${data.settings.Judul_Ujian}" (${data.students.length} siswa, ${data.questions.length} soal) berhasil disinkronkan.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal terhubung ke server Spreadsheet.';
      setTestResult({
        ok: false,
        message: msg,
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="server-config-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 id="server-config-title" className="text-lg font-bold text-slate-900">
                Pengaturan Link Server Spreadsheet
              </h2>
              <p className="text-sm text-slate-500">
                Hubungkan aplikasi ke Google Apps Script Web App sesi ujian Anda.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup pengaturan server"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="gas-url-input"
              className="mb-1.5 block text-sm font-semibold text-slate-800"
            >
              URL Web App Google Apps Script
            </label>
            <textarea
              id="gas-url-input"
              rows={3}
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-800 transition-colors focus:border-sky-600 focus:bg-white focus:outline-none"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Link ini tersimpan secara lokal di browser perangkat ini dan dapat diganti kapan saja saat membuka sesi ujian baru.
            </p>
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            Gunakan Link Default
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleTestAndSync}
              disabled={isTesting}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${isTesting ? 'animate-spin' : ''}`} />
              {isTesting ? 'Menghubungkan...' : 'Tes Koneksi & Sinkronisasi Data'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
