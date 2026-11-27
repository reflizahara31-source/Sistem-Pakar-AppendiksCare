import { KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { AuthAccount, PatientRecord } from '../types/clinical';

interface LoginViewProps {
  onAuthenticated: (token: string, user: AuthAccount, patient?: PatientRecord) => void;
  onGoRegister: () => void;
}

export function LoginView({ onAuthenticated, onGoRegister }: LoginViewProps) {
  const [needsSetup, setNeedsSetup] = useState(false);
  const [showSetupForm, setShowSetupForm] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // First-run admin/doctor activation state
  const [admUser, setAdmUser] = useState('admin');
  const [admName, setAdmName] = useState('Administrator Klinik');
  const [admPass, setAdmPass] = useState('');
  const [docUser, setDocUser] = useState('dokter');
  const [docName, setDocName] = useState('Dr. Francesco');
  const [docPass, setDocPass] = useState('');

  useEffect(() => {
    api
      .getAuthStatus()
      .then((res) => setNeedsSetup(res.needsSetup))
      .catch(() => setNeedsSetup(false));
  }, []);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setMsg('');
    setSubmitting(true);
    try {
      const res = await api.login(username, password);
      setPassword('');
      onAuthenticated(res.token, res.user, res.patient);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetup(e: FormEvent) {
    e.preventDefault();
    setError('');
    setMsg('');
    setSubmitting(true);
    try {
      await api.setupInitialStaff({
        adminUsername: admUser,
        adminName: admName,
        adminPassword: admPass,
        doctorUsername: docPass ? docUser : undefined,
        doctorName: docPass ? docName : undefined,
        doctorPassword: docPass || undefined,
      });
      setNeedsSetup(false);
      setShowSetupForm(false);
      setUsername(admUser);
      setMsg('Akun Administrator dan Dokter berhasil diaktifkan. Silakan masuk.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (showSetupForm && needsSetup) {
    return (
      <div className="max-w-3xl mx-auto py-6 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Aktivasi Akun Admin &amp; Dokter Awal</h1>
            <p className="text-sm text-slate-600 mt-1">
              Tetapkan username dan password untuk pengelola pertama sistem.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSetupForm(false)}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Kembali ke Masuk
          </button>
        </div>

        <form onSubmit={handleSetup} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {error && (
            <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
                Akun Administrator (Wajib)
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username Admin</label>
                <input
                  type="text"
                  required
                  value={admUser}
                  onChange={(e) => setAdmUser(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={admName}
                  onChange={(e) => setAdmName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password Admin (min. 6 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={admPass}
                  onChange={(e) => setAdmPass(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#0F766E]" />
                Akun Dokter Awal (Opsional)
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username Dokter</label>
                <input
                  type="text"
                  value={docUser}
                  onChange={(e) => setDocUser(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Dokter</label>
                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password Dokter (min. 6 karakter)
                </label>
                <input
                  type="password"
                  value={docPass}
                  onChange={(e) => setDocPass(e.target.value)}
                  placeholder="Kosongkan jika dibuat nanti"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] cursor-pointer"
          >
            {submitting ? 'Mengaktifkan...' : 'Aktifkan Akun'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-8 space-y-4">
      <form
        onSubmit={handleLogin}
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#0F766E]">
            <KeyRound className="w-5 h-5" />
            <span className="text-xs font-semibold">Masuk Akun</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">Masuk ke ApendiksCare</h1>
          <p className="text-xs text-slate-500">
            Gunakan username dan password akun Pasien, Dokter, atau Administrator Anda.
          </p>
        </div>

        {msg && (
          <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
            {msg}
          </div>
        )}
        {error && (
          <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Masukkan username Anda"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
        >
          {submitting ? 'Memverifikasi...' : 'Masuk'}
        </button>

        <div className="pt-3 border-t border-slate-100 text-center space-y-2 text-xs text-slate-600">
          <div>
            Belum punya akun pasien?{' '}
            <button
              type="button"
              onClick={onGoRegister}
              className="font-semibold text-[#0F766E] hover:underline cursor-pointer"
            >
              Daftar di sini
            </button>
          </div>
          {needsSetup && (
            <div>
              <button
                type="button"
                onClick={() => setShowSetupForm(true)}
                className="text-slate-500 underline hover:text-slate-800 cursor-pointer"
              >
                Aktivasi akun Admin &amp; Dokter pertama kali
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
