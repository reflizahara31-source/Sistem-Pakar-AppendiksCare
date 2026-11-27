import { ArrowRight, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { AuthAccount, PatientRecord } from '../types/clinical';

interface PatientRegistrationViewProps {
  onRegisteredAndSignedIn: (token: string, user: AuthAccount, patient: PatientRecord) => void;
  onGoToLogin: () => void;
}

export function PatientRegistrationView({
  onRegisteredAndSignedIn,
  onGoToLogin,
}: PatientRegistrationViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('25');
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.registerPatient({
        username,
        password,
        full_name: fullName,
        age: Number(age),
        gender,
        phone,
        address,
        medical_history: medicalHistory,
      });
      onRegisteredAndSignedIn(res.token, res.user, res.patient);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold text-slate-900">Pendaftaran Pasien</h1>
        <p className="text-sm text-slate-600 mt-1">
          Lengkapi data diri serta buat username dan password untuk langsung memulai konsultasi mandiri.
        </p>
      </div>

      <form
        onSubmit={handleRegister}
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
      >
        <div className="flex items-center gap-2 text-slate-900 border-b border-slate-100 pb-3">
          <UserPlus className="w-5 h-5 text-[#0F766E]" />
          <h2 className="text-base font-semibold">Formulir Akun &amp; Identitas Pasien</h2>
        </div>

        {error && (
          <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Username (Untuk Masuk Kembali) *
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Contoh: siti_rahma"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Password (Min. 6 Karakter) *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama Lengkap Pasien *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Siti Rahmawati"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Usia (Tahun) *
            </label>
            <input
              type="number"
              required
              min={1}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Jenis Kelamin *
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'Laki-laki' | 'Perempuan')}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            >
              <option value="Laki-laki">Laki-laki</option>
              <option value="Perempuan">Perempuan</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nomor Telepon / WhatsApp *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08xxxxxxxxxx"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Alamat Domisili
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Jalan, Kelurahan, Kecamatan, Kota"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Riwayat Penyakit / Alergi Obat (Jika Ada)
            </label>
            <textarea
              rows={2}
              value={medicalHistory}
              onChange={(e) => setMedicalHistory(e.target.value)}
              placeholder="Contoh: Riwayat maag kronis, alergi obat tertentu, atau tidak ada."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Mendaftarkan...' : 'Daftar & Mulai Konsultasi'}
            <ArrowRight className="w-4 h-4" />
          </button>

          <span className="text-xs text-slate-600">
            Sudah punya akun?{' '}
            <button
              type="button"
              onClick={onGoToLogin}
              className="font-semibold text-[#0F766E] hover:underline cursor-pointer"
            >
              Masuk di sini
            </button>
          </span>
        </div>
      </form>
    </div>
  );
}
