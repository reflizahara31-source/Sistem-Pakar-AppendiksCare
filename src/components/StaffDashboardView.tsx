import {
  Download,
  FileCheck2,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type {
  AuthAccount,
  ConsultationRecord,
  DashboardStats,
  DiseaseItem,
  FactItem,
  PatientRecord,
  RuleItem,
  StaffRole,
  StaffUser,
} from '../types/clinical';
import { DashboardAnalytics } from './DashboardAnalytics';
import { getUrgencyPresentation } from './TopBar';

interface StaffDashboardViewProps {
  token: string;
  authUser: AuthAccount;
  facts: FactItem[];
  diseases: DiseaseItem[];
  rules: RuleItem[];
  onLogout: () => void;
  onKnowledgeBaseUpdated: () => void;
}

type SidebarSection = 'dashboard' | 'reviews' | 'kb' | 'patients' | 'users';

const GROUP_OPTIONS = [
  'Keluhan Nyeri & Lokasi',
  'Gejala Penyerta & Demam',
  'Pemeriksaan Fisik & Tanda Darurat',
  'Faktor Penyebab & Diagnosis Banding',
];

export function StaffDashboardView({
  token,
  authUser,
  facts,
  diseases,
  rules,
  onLogout,
  onKnowledgeBaseUpdated,
}: StaffDashboardViewProps) {
  const isAdmin = authUser.role === 'admin';
  const [section, setSection] = useState<SidebarSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [urgencyFilter, setUrgencyFilter] = useState('Semua');
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [patientQuery, setPatientQuery] = useState('');
  const [usersList, setUsersList] = useState<StaffUser[]>([]);
  const [actionMsg, setActionMsg] = useState('');

  // Consultation review form
  const [activeConsult, setActiveConsult] = useState<ConsultationRecord | null>(null);
  const [revStatus, setRevStatus] = useState('Terverifikasi Dokter');
  const [revNotes, setRevNotes] = useState('');

  // Add / Edit Fact (Doctor only)
  const [editingFactCode, setEditingFactCode] = useState<string | null>(null);
  const [factCode, setFactCode] = useState('');
  const [factName, setFactName] = useState('');
  const [factCategory, setFactCategory] = useState('Gejala klinis');
  const [factType, setFactType] = useState<'symptom' | 'etiology' | 'differential'>('symptom');
  const [factCf, setFactCf] = useState('0.7');
  const [factGroup, setFactGroup] = useState('Keluhan Nyeri & Lokasi');
  const [factDesc, setFactDesc] = useState('');

  // Add / Edit Rule form (Doctor only)
  const [ruleCode, setRuleCode] = useState('');
  const [ruleDisease, setRuleDisease] = useState('P01');
  const [rulePos, setRulePos] = useState('');
  const [ruleNeg, setRuleNeg] = useState('');

  // Admin new user form
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('doctor');
  const [newSpecialty, setNewSpecialty] = useState('Dokter Umum');
  const [newPassword, setNewPassword] = useState('');

  async function refreshData(filter = urgencyFilter) {
    try {
      const [st, cons, pts] = await Promise.all([
        api.getDashboardStats(token),
        api.getDoctorConsultations(token, filter),
        api.getPatientsList(token, patientQuery),
      ]);
      setStats(st);
      setConsultations(cons.consultations);
      setPatients(pts.patients);

      if (isAdmin) {
        const us = await api.getAdminUsers(token);
        setUsersList(us.users);
      }
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }

  useEffect(() => {
    refreshData(urgencyFilter);
  }, [token, urgencyFilter]);

  function selectSection(next: SidebarSection) {
    setSection(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetFactForm() {
    setEditingFactCode(null);
    setFactCode('');
    setFactName('');
    setFactCategory('Gejala klinis');
    setFactType('symptom');
    setFactCf('0.7');
    setFactGroup('Keluhan Nyeri & Lokasi');
    setFactDesc('');
  }

  function startEditFact(f: FactItem) {
    setEditingFactCode(f.code);
    setFactCode(f.code);
    setFactName(f.name);
    setFactCategory(f.category);
    setFactType(f.fact_type);
    setFactCf(f.cf_expert !== null ? String(f.cf_expert) : '');
    setFactGroup(f.group_label);
    setFactDesc(f.description);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSaveFact(e: FormEvent) {
    e.preventDefault();
    const cfValue = factCf.trim() === '' ? null : Number(factCf);
    try {
      if (editingFactCode) {
        await api.updateFact(token, editingFactCode, {
          name: factName,
          category: factCategory,
          fact_type: factType,
          cf_expert: cfValue,
          description: factDesc,
          group_label: factGroup,
        });
        setActionMsg(`Gejala ${editingFactCode} berhasil diperbarui.`);
      } else {
        await api.createFact(token, {
          code: factCode.trim().toUpperCase(),
          name: factName,
          category: factCategory,
          fact_type: factType,
          cf_expert: cfValue,
          description: factDesc,
          group_label: factGroup,
        });
        setActionMsg(`Gejala ${factCode.toUpperCase()} berhasil ditambahkan.`);
      }
      resetFactForm();
      onKnowledgeBaseUpdated();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }

  async function handleDeleteFact(code: string) {
    try {
      await api.deleteFact(token, code);
      setActionMsg(`Gejala ${code} berhasil dihapus.`);
      if (editingFactCode === code) resetFactForm();
      onKnowledgeBaseUpdated();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }

  async function handleSaveRule(e: FormEvent) {
    e.preventDefault();
    const posList = rulePos
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const negList = ruleNeg
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    try {
      await api.upsertRule(token, {
        code: ruleCode.trim().toUpperCase(),
        disease_code: ruleDisease,
        positive_premises: posList,
        negative_premises: negList,
        description: [...posList, ...negList.map((n) => `NOT ${n}`)].join(' AND '),
        eval_order: rules.length + 1,
      });
      setRuleCode('');
      setRulePos('');
      setRuleNeg('');
      setActionMsg('Aturan IF-THEN berhasil disimpan.');
      onKnowledgeBaseUpdated();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }

  async function handleDeleteRule(code: string) {
    try {
      await api.deleteRule(token, code);
      setActionMsg(`Aturan ${code} dihapus.`);
      onKnowledgeBaseUpdated();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }

  async function handleSaveReview(e: FormEvent) {
    e.preventDefault();
    if (!activeConsult) return;
    try {
      await api.reviewConsultation(token, activeConsult.id, revStatus, revNotes);
      setActionMsg(`Tinjauan untuk ${activeConsult.consult_code} tersimpan.`);
      setActiveConsult(null);
      await refreshData();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    try {
      await api.createAdminUser(token, {
        username: newUsername,
        full_name: newFullName,
        role: newRole,
        specialty: newSpecialty,
        password: newPassword,
      });
      setNewUsername('');
      setNewFullName('');
      setNewPassword('');
      setActionMsg('Akun staf baru berhasil dibuat.');
      await refreshData();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }

  async function handleToggleUser(u: StaffUser) {
    try {
      await api.setUserActive(token, u.id, !u.is_active);
      await refreshData();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }

  function exportPatientsCsv() {
    const header = [
      'No_RM',
      'Username',
      'Nama_Lengkap',
      'Usia',
      'Jenis_Kelamin',
      'Telepon',
      'Alamat',
      'Riwayat',
      'Terdaftar',
    ];
    const rows = patients.map((p) =>
      [
        p.mr_number,
        p.username,
        p.full_name,
        p.age,
        p.gender,
        p.phone,
        p.address,
        p.medical_history,
        p.created_at,
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'data_pasien_apendisitis.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  // Doctor ONLY gets 'kb' (Gejala & Basis Pengetahuan); Admin gets user/patient/review management
  const sidebarItems: Array<{ id: SidebarSection; label: string; icon: typeof LayoutDashboard }> =
    isAdmin
      ? [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'reviews', label: 'Tinjauan Konsultasi', icon: FileCheck2 },
          { id: 'patients', label: 'Data Pasien', icon: UserCheck },
          { id: 'users', label: 'Akun Dokter & Admin', icon: Users },
        ]
      : [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'reviews', label: 'Tinjauan Konsultasi', icon: FileCheck2 },
          { id: 'kb', label: 'Gejala & Basis Pengetahuan', icon: Settings },
          { id: 'patients', label: 'Data Pasien', icon: Users },
        ];

  const renderSidebarNav = () => (
    <div className="flex flex-col h-full justify-between">
      <div className="space-y-6">
        <div className="px-2">
          <div className="text-lg font-bold tracking-tight text-slate-900">ApendiksCare</div>
          <div className="text-xs text-slate-500 mt-1">
            {authUser.full_name} · {isAdmin ? 'Administrator' : 'Dokter'}
          </div>
        </div>

        <nav className="space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer text-left ${
                  active
                    ? 'bg-teal-50 text-[#0F766E] font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-slate-200">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Fixed Desktop Sidebar — compact width (w-56) and always visible */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-56 z-30 bg-white border-r border-slate-200 p-4 overflow-y-auto">
        {renderSidebarNav()}
      </aside>

      {/* Sticky Mobile Header + Compact Right Drawer */}
      <header className="lg:hidden bg-white border-b border-slate-200 px-4 h-14 flex items-center justify-between sticky top-0 z-40">
        <div className="font-bold text-slate-900">ApendiksCare</div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="p-2 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
          aria-label="Menu Samping"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {mobileMenuOpen && (
        <>
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden fixed inset-0 top-14 z-20 bg-slate-900/25"
          />
          <div className="lg:hidden fixed top-14 bottom-0 right-0 w-60 z-30 bg-white border-l border-slate-200 p-4 shadow-xl overflow-y-auto">
            {renderSidebarNav()}
          </div>
        </>
      )}

      {/* Main Content Area offset for fixed sidebar */}
      <div className="lg:pl-56">
        <main className="p-5 sm:p-7 max-w-[1040px] mx-auto w-full space-y-6">
          <div className="border-b border-slate-200 pb-4">
            <h1 className="text-2xl font-bold text-slate-900">
              {sidebarItems.find((s) => s.id === section)?.label}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin ? 'Panel Pengelolaan Administrator' : 'Panel Klinis Dokter'} ·{' '}
              {authUser.full_name}
            </p>
          </div>

          {actionMsg && (
            <div className="p-3 text-xs text-teal-900 bg-teal-50 border border-teal-200 rounded-lg flex items-center justify-between">
              <span>{actionMsg}</span>
              <button
                type="button"
                onClick={() => setActionMsg('')}
                className="underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {section === 'dashboard' && <DashboardAnalytics stats={stats} />}

          {section === 'reviews' && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-600 leading-relaxed">
                <strong>Apa itu Tinjauan Konsultasi?</strong> Tinjauan adalah proses pemeriksaan ulang
                oleh dokter terhadap hasil penapisan otomatis pasien (gejala yang dilaporkan, nilai CF,
                dan tingkat urgensi) untuk memberikan status verifikasi serta catatan medis lanjutan.
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-slate-600">
                  Total tercatat:{' '}
                  <strong className="font-mono text-slate-900">{consultations.length}</strong> kasus
                </div>
                <select
                  value={urgencyFilter}
                  onChange={(e) => setUrgencyFilter(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Semua">Semua Tingkat Urgensi</option>
                  <option value="Darurat CITO">Darurat CITO</option>
                  <option value="Darurat sedang">Darurat sedang</option>
                  <option value="Rutin/terjadwal">Rutin/terjadwal</option>
                  <option value="Rutin/ringan">Rutin/ringan</option>
                  <option value="Rutin/evaluasi">Rutin/evaluasi</option>
                  <option value="Normal">Normal</option>
                </select>
              </div>

              {consultations.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                  Belum ada riwayat konsultasi pasien pada filter ini.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-3 px-4">Kode</th>
                          <th className="py-3 px-4">Pasien</th>
                          <th className="py-3 px-4">Diagnosis Sistem</th>
                          <th className="py-3 px-4">Urgensi</th>
                          <th className="py-3 px-4 text-right">CF</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {consultations.map((c) => {
                          const urg = getUrgencyPresentation(c.urgency);
                          return (
                            <tr key={c.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                                {c.consult_code}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-medium text-slate-900">{c.patient_name}</div>
                                <div className="text-slate-500 font-mono">
                                  {c.mr_number} · {c.age} th
                                </div>
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-800">
                                {c.primary_disease_code} — {c.primary_disease_name}
                              </td>
                              <td className="py-3 px-4">
                                <span className={`font-semibold ${urg.text}`}>{c.urgency}</span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold text-[#0F766E]">
                                {(c.cf_interview * 100).toFixed(2)}%
                              </td>
                              <td className="py-3 px-4 text-slate-700">{c.review_status}</td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveConsult(c);
                                    setRevStatus(c.review_status);
                                    setRevNotes(c.doctor_notes || '');
                                  }}
                                  className="px-3 py-1.5 text-xs font-medium text-[#0F766E] border border-[#0F766E]/30 rounded hover:bg-teal-50 cursor-pointer"
                                >
                                  Tinjau
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeConsult && (
                <form
                  onSubmit={handleSaveReview}
                  className="bg-white border border-[#0F766E]/40 rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        Verifikasi Kasus {activeConsult.consult_code} — {activeConsult.patient_name}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        {activeConsult.primary_disease_code} ({activeConsult.primary_disease_name}) ·
                        CF {(activeConsult.cf_interview * 100).toFixed(2)}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveConsult(null)}
                      className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>

                  {/* Reported Symptoms Preview */}
                  {(() => {
                    let parsedFacts: Record<string, number> = {};
                    try {
                      parsedFacts = JSON.parse(activeConsult.selected_facts_json || '{}');
                    } catch {
                      parsedFacts = {};
                    }
                    const entries = Object.entries(parsedFacts);
                    return (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs">
                        <div className="font-semibold text-slate-800">
                          Gejala &amp; Faktor yang Dilaporkan Pasien:
                        </div>
                        {entries.length === 0 ? (
                          <div className="text-slate-500">
                            Tidak ada gejala atau faktor risiko yang dilaporkan.
                          </div>
                        ) : (
                          <ul className="space-y-1 text-slate-700">
                            {entries.map(([code, cfVal]) => {
                              const fObj = facts.find((f) => f.code === code);
                              return (
                                <li key={code}>
                                  <span className="font-mono font-semibold text-[#0F766E] mr-1.5">
                                    {code}
                                  </span>
                                  <span>{fObj?.name ?? code}</span>
                                  <span className="font-mono text-slate-500 ml-1.5">
                                    (Keyakinan: {Number(cfVal).toFixed(1)})
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Status Verifikasi
                      </label>
                      <select
                        value={revStatus}
                        onChange={(e) => setRevStatus(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Menunggu Tinjauan">Menunggu Tinjauan</option>
                        <option value="Terverifikasi Dokter">Terverifikasi Dokter</option>
                        <option value="Dirujuk ke IGD / Bedah">Dirujuk ke IGD / Bedah</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Catatan Klinis Dokter
                      </label>
                      <textarea
                        rows={2}
                        value={revNotes}
                        onChange={(e) => setRevNotes(e.target.value)}
                        placeholder="Tuliskan hasil pemeriksaan fisik atau tindak lanjut untuk pasien..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] cursor-pointer"
                  >
                    Simpan Verifikasi
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Knowledge Base CRUD — DOCTOR ONLY */}
          {!isAdmin && section === 'kb' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <form
                  onSubmit={handleSaveFact}
                  className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <Plus className="w-4 h-4 text-[#0F766E]" />
                      {editingFactCode
                        ? `Edit Gejala (${editingFactCode})`
                        : 'Tambah Gejala / Fakta Baru'}
                    </h2>
                    {editingFactCode && (
                      <button
                        type="button"
                        onClick={resetFactForm}
                        className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Kode *</label>
                      <input
                        type="text"
                        required
                        disabled={Boolean(editingFactCode)}
                        value={factCode}
                        onChange={(e) => setFactCode(e.target.value.toUpperCase())}
                        placeholder="G012 / F004"
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        CF Pakar (0–1)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={1}
                        step={0.05}
                        value={factCf}
                        onChange={(e) => setFactCf(e.target.value)}
                        placeholder="Kosong = belum ada"
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Gejala / Fakta *
                    </label>
                    <input
                      type="text"
                      required
                      value={factName}
                      onChange={(e) => setFactName(e.target.value)}
                      placeholder="Contoh: Nyeri saat batuk di perut kanan bawah"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Jenis Fakta
                      </label>
                      <select
                        value={factType}
                        onChange={(e) =>
                          setFactType(e.target.value as 'symptom' | 'etiology' | 'differential')
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="symptom">Gejala Klinis</option>
                        <option value="etiology">Faktor Penyebab</option>
                        <option value="differential">Diagnosis Banding</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Kategori
                      </label>
                      <input
                        type="text"
                        required
                        value={factCategory}
                        onChange={(e) => setFactCategory(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kelompok Konsultasi
                    </label>
                    <select
                      value={factGroup}
                      onChange={(e) => setFactGroup(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {GROUP_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Deskripsi Klinis
                    </label>
                    <textarea
                      rows={2}
                      value={factDesc}
                      onChange={(e) => setFactDesc(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] cursor-pointer"
                  >
                    {editingFactCode
                      ? 'Simpan Perubahan Gejala'
                      : 'Tambahkan Gejala ke Basis Pengetahuan'}
                  </button>
                </form>

                {/* Facts Table */}
                <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Daftar Gejala &amp; Basis Pengetahuan ({facts.length})
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3">Kode</th>
                          <th className="py-2.5 px-3">Gejala / Fakta</th>
                          <th className="py-2.5 px-3 text-right">CF</th>
                          <th className="py-2.5 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {facts.map((f) => (
                          <tr key={f.code} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                              {f.code}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-slate-900">{f.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {f.category} · {f.group_label}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#0F766E] font-semibold">
                              {f.cf_expert !== null ? f.cf_expert.toFixed(2) : '–'}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                              <button
                                type="button"
                                onClick={() => startEditFact(f)}
                                title="Edit gejala"
                                className="inline-flex items-center p-1.5 text-slate-600 hover:text-[#0F766E] border border-slate-200 rounded cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteFact(f.code)}
                                title="Hapus gejala"
                                className="inline-flex items-center p-1.5 text-slate-600 hover:text-red-700 border border-slate-200 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Rules Management */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <GitBranch className="w-4 h-4 text-[#0F766E]" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Kelola Aturan Inferensi IF-THEN ({rules.length})
                  </h2>
                </div>

                <form
                  onSubmit={handleSaveRule}
                  className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kode Aturan
                    </label>
                    <input
                      type="text"
                      required
                      value={ruleCode}
                      onChange={(e) => setRuleCode(e.target.value.toUpperCase())}
                      placeholder="R06"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kesimpulan
                    </label>
                    <select
                      value={ruleDisease}
                      onChange={(e) => setRuleDisease(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {diseases.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Premis Positif (pisah koma)
                    </label>
                    <input
                      type="text"
                      required
                      value={rulePos}
                      onChange={(e) => setRulePos(e.target.value)}
                      placeholder="G003, G004, G009"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Premis NOT (opsional)
                    </label>
                    <input
                      type="text"
                      value={ruleNeg}
                      onChange={(e) => setRuleNeg(e.target.value)}
                      placeholder="G002"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    Simpan Aturan
                  </button>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {rules.map((r) => {
                    const dis = diseases.find((d) => d.code === r.disease_code);
                    return (
                      <div
                        key={r.code}
                        className="border border-slate-200 rounded-lg p-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="font-mono font-semibold text-[#0F766E]">
                            {r.code} → {r.disease_code} ({dis?.name})
                          </div>
                          <div className="font-mono text-slate-700">{r.description}</div>
                          <div className="text-slate-500">Urgensi: {dis?.urgency}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(r.code)}
                          title="Hapus aturan"
                          className="p-1.5 text-slate-500 hover:text-red-700 border border-slate-200 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Patients Master Table */}
          {section === 'patients' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={patientQuery}
                      onChange={(e) => setPatientQuery(e.target.value)}
                      placeholder="Cari nama, username, No. RM, atau telepon..."
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => refreshData()}
                    className="px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
                  >
                    Cari
                  </button>
                </div>
                <button
                  type="button"
                  onClick={exportPatientsCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white rounded-lg hover:bg-slate-50 cursor-pointer self-start"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor CSV
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">No. RM</th>
                        <th className="py-3 px-4">Username</th>
                        <th className="py-3 px-4">Nama Lengkap</th>
                        <th className="py-3 px-4">Usia / JK</th>
                        <th className="py-3 px-4">Alamat / Sumber</th>
                        <th className="py-3 px-4">Terdaftar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {patients.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            Belum ada data pasien terdaftar.
                          </td>
                        </tr>
                      ) : (
                        patients.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                              {p.mr_number}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700">
                              {p.username || '–'}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900">{p.full_name}</td>
                            <td className="py-3 px-4 text-slate-600">
                              {p.age} th · {p.gender}
                            </td>
                            <td className="py-3 px-4 text-slate-600">{p.address || '–'}</td>
                            <td className="py-3 px-4 font-mono text-slate-500">{p.created_at}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Admin Users Management */}
          {isAdmin && section === 'users' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateUser}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit"
              >
                <h2 className="text-base font-semibold text-slate-900">
                  Tambah Akun Dokter / Admin
                </h2>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                    <input
                      type="text"
                      required
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Peran</label>
                      <select
                        value={newRole}
                        onChange={(e) => setNewRole(e.target.value as StaffRole)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="doctor">Dokter</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Unit / Spesialisasi
                      </label>
                      <input
                        type="text"
                        value={newSpecialty}
                        onChange={(e) => setNewSpecialty(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password Awal
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] cursor-pointer"
                >
                  Buat Akun
                </button>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100">
                  <h2 className="text-base font-semibold text-slate-900">
                    Daftar Akun Dokter &amp; Admin
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {usersList.map((u) => (
                    <div
                      key={u.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {u.full_name}{' '}
                          <span className="font-mono text-slate-500 font-normal">
                            ({u.username})
                          </span>
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          {u.role === 'admin' ? 'Administrator' : 'Dokter'} ·{' '}
                          {u.specialty || 'Umum'} ·{' '}
                          <span
                            className={
                              u.is_active ? 'text-emerald-700 font-medium' : 'text-red-700'
                            }
                          >
                            {u.is_active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                      </div>
                      {u.id !== authUser.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleUser(u)}
                          className="px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
