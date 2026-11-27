import { ClipboardList, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { AuthAccount, ConsultationRecord } from '../types/clinical';
import { getUrgencyPresentation } from './TopBar';

interface PatientHistoryViewProps {
  token: string | null;
  authUser: AuthAccount | null;
}

export function PatientHistoryView({ token, authUser }: PatientHistoryViewProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [records, setRecords] = useState<ConsultationRecord[]>([]);

  useEffect(() => {
    if (token && authUser?.role === 'patient') {
      setLoading(true);
      api
        .getMyConsultations(token)
        .then((res) => {
          setRecords(res.consultations);
          setSearched(true);
          setError('');
        })
        .catch((err) => setError((err as Error).message))
        .finally(() => setLoading(false));
    }
  }, [token, authUser]);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { consultations } = await api.lookupConsultations(query);
      setRecords(consultations);
      setSearched(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold text-slate-900">
          {authUser?.role === 'patient' ? 'Riwayat Konsultasi Saya' : 'Cek Riwayat & Verifikasi Dokter'}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {authUser?.role === 'patient'
            ? `Menampilkan riwayat konsultasi dan catatan klinis dokter untuk akun ${authUser.full_name} (${authUser.mr_number}).`
            : 'Masukkan Kode Konsultasi (KNS-...) atau Nomor Rekam Medis (RM-...) untuk memantau hasil dan catatan dokter.'}
        </p>
      </div>

      {authUser?.role !== 'patient' && (
        <form
          onSubmit={handleSearch}
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Contoh: KNS-261126-C3D4 atau RM-261126-A1B2"
              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {loading ? 'Mencari...' : 'Cari Riwayat'}
          </button>
        </form>
      )}

      {error && (
        <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}

      {loading && (
        <div className="py-12 text-center text-sm text-slate-500">Memuat riwayat konsultasi...</div>
      )}

      {!loading && searched && records.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-900">Belum Ada Riwayat Konsultasi</div>
          <p className="text-xs text-slate-500">
            {authUser?.role === 'patient'
              ? 'Hasil konsultasi mandiri Anda akan tampil otomatis di halaman ini setelah Anda menyelesaikan konsultasi.'
              : 'Pastikan Nomor Rekam Medis atau Kode Konsultasi yang Anda masukkan sudah benar.'}
          </p>
        </div>
      )}

      <div className="space-y-4">
        {records.map((rec) => {
          const urg = getUrgencyPresentation(rec.urgency);
          const UrgIcon = urg.Icon;
          return (
            <div key={rec.id} className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {rec.consult_code} · {rec.mr_number} · {rec.created_at}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                    {rec.primary_disease_code} — {rec.primary_disease_name}
                  </h3>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-xs text-slate-500">Certainty Factor</div>
                  <div className="text-xl font-bold font-mono text-[#0F766E]">
                    {(rec.cf_interview * 100).toFixed(2)}%
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border font-semibold ${urg.bg} ${urg.border} ${urg.text}`}>
                  <UrgIcon className="w-3.5 h-3.5" />
                  {urg.label}
                </span>
                <span className="text-slate-600">
                  Status Tinjauan: <strong className="text-slate-900">{rec.review_status}</strong>
                </span>
                {rec.reviewed_by && (
                  <span className="text-slate-500">
                    Oleh {rec.reviewed_by} · {rec.reviewed_at}
                  </span>
                )}
              </div>

              {rec.doctor_notes && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-sm text-slate-800">
                  <div className="text-xs font-semibold text-slate-600 mb-1">Catatan Klinis Dokter:</div>
                  {rec.doctor_notes}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
