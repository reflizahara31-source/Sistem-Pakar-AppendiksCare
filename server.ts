import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  authenticateAndCreateSession,
  bootstrapInitialStaff,
  createFact,
  createSessionForAccount,
  createStaffUser,
  deleteFact,
  deleteRule,
  deleteSession,
  getDashboardStats,
  getKnowledgeBase,
  getPatientById,
  getSessionByToken,
  hasAnyAdmin,
  initDatabase,
  listAllConsultations,
  listConsultationsByPatientId,
  listPatients,
  listStaffUsers,
  lookupConsultations,
  registerPatient,
  resetStaffPassword,
  saveConsultation,
  setStaffActiveStatus,
  updateConsultationReview,
  updateDiseaseMetadata,
  updateFact,
  updateFactExpertCf,
  upsertRule,
  type AuthAccount,
  type UserRole,
} from './server/db.ts';
import { evaluateInference } from './server/inference.ts';
import { PAPER_SCENARIOS } from './server/knowledgeBase.ts';

dotenv.config();
initDatabase();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '1mb' }));

interface AuthenticatedRequest extends Request {
  authUser?: AuthAccount;
  sessionToken?: string;
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length > 0 ? token : null;
}

function requireAuth(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const session = getSessionByToken(token);
    if (!session) {
      res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir.' });
      return;
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(session.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin untuk aksi ini.' });
      return;
    }
    req.authUser = session;
    req.sessionToken = token;
    next();
  };
}

// Health & Public Knowledge Base
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/knowledge-base', (_req, res) => {
  const kb = getKnowledgeBase();
  res.json({ ...kb, scenarios: PAPER_SCENARIOS });
});

// Patient Registration (Username + Password) & Auto-Login
app.post('/api/patients/register', (req, res) => {
  const { username, password, full_name, age, gender, phone, address, medical_history, mr_number } =
    req.body ?? {};

  if (typeof username !== 'string' || !/^[a-zA-Z0-9_.-]{3,30}$/.test(username.trim())) {
    res.status(400).json({ error: 'Username harus 3–30 karakter (huruf, angka, titik, atau garis bawah).' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password minimal 6 karakter.' });
    return;
  }
  if (typeof full_name !== 'string' || full_name.trim().length < 2) {
    res.status(400).json({ error: 'Nama lengkap pasien wajib diisi.' });
    return;
  }
  const numericAge = Number(age);
  if (!Number.isInteger(numericAge) || numericAge < 1 || numericAge > 120) {
    res.status(400).json({ error: 'Usia harus berupa angka antara 1 hingga 120 tahun.' });
    return;
  }
  if (gender !== 'Laki-laki' && gender !== 'Perempuan') {
    res.status(400).json({ error: 'Jenis kelamin harus Laki-laki atau Perempuan.' });
    return;
  }
  if (typeof phone !== 'string' || phone.trim().length < 6) {
    res.status(400).json({ error: 'Nomor telepon/WhatsApp wajib diisi.' });
    return;
  }

  const outcome = registerPatient({
    username,
    password,
    full_name,
    age: numericAge,
    gender,
    phone,
    address: typeof address === 'string' ? address : '',
    medical_history: typeof medical_history === 'string' ? medical_history : '',
    mr_number: typeof mr_number === 'string' ? mr_number : undefined,
  });

  if (!outcome.ok) {
    res.status(409).json({ error: outcome.error });
    return;
  }

  const patient = outcome.patient;
  const user: AuthAccount = {
    id: patient.id,
    username: patient.username,
    full_name: patient.full_name,
    role: 'patient',
    specialty: 'Pasien Terdaftar',
    mr_number: patient.mr_number,
  };
  const token = createSessionForAccount(user);

  res.status(201).json({ patient, token, user });
});

// Patient Self-Consultation (requires logged-in patient, or patient_id passed by authenticated session)
app.post('/api/consultations', requireAuth('patient', 'doctor', 'admin'), (req: AuthenticatedRequest, res) => {
  const { patient_id, selected_facts } = req.body ?? {};
  const targetPatientId =
    req.authUser?.role === 'patient' ? req.authUser.id : Number(patient_id);

  if (!Number.isInteger(targetPatientId) || targetPatientId <= 0) {
    res.status(400).json({ error: 'Identitas pasien tidak valid.' });
    return;
  }
  const patient = getPatientById(targetPatientId);
  if (!patient) {
    res.status(404).json({ error: 'Data pasien tidak ditemukan.' });
    return;
  }

  if (!selected_facts || typeof selected_facts !== 'object' || Array.isArray(selected_facts)) {
    res.status(400).json({ error: 'Format gejala tidak valid.' });
    return;
  }

  const cleanInputs: Record<string, number> = {};
  for (const [code, rawVal] of Object.entries(selected_facts)) {
    const val = Number(rawVal);
    if (!Number.isFinite(val) || val < 0 || val > 1) {
      res.status(400).json({ error: `Nilai keyakinan untuk ${code} harus antara 0.0 dan 1.0.` });
      return;
    }
    if (val > 0) {
      cleanInputs[code] = Math.round(val * 100) / 100;
    }
  }

  const kb = getKnowledgeBase();
  const result = evaluateInference(cleanInputs, kb.facts, kb.diseases, kb.rules);
  const consultation = saveConsultation(patient.id, cleanInputs, result);

  res.status(201).json({ consultation, result, patient });
});

// Logged-in patient's own consultation history
app.get('/api/patient/consultations', requireAuth('patient'), (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ error: 'Tidak terautentikasi.' });
    return;
  }
  const consultations = listConsultationsByPatientId(req.authUser.id);
  res.json({ consultations });
});

app.get('/api/consultations/lookup', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  if (!q.trim()) {
    res.status(400).json({ error: 'Masukkan Kode Konsultasi (KNS-...) atau Nomor Rekam Medis (RM-...).' });
    return;
  }
  const records = lookupConsultations(q);
  res.json({ consultations: records });
});

// Unified Authentication Status, First-Run Setup, Login, Logout
app.get('/api/auth/status', (_req, res) => {
  const envPassConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  res.json({
    needsSetup: !hasAnyAdmin() && !envPassConfigured,
    envAdminConfigured: envPassConfigured,
  });
});

app.post('/api/auth/setup', (req, res) => {
  const { adminUsername, adminName, adminPassword, doctorUsername, doctorName, doctorPassword } = req.body ?? {};
  if (typeof adminUsername !== 'string' || adminUsername.trim().length < 3) {
    res.status(400).json({ error: 'Username admin minimal 3 karakter.' });
    return;
  }
  if (typeof adminName !== 'string' || adminName.trim().length < 2) {
    res.status(400).json({ error: 'Nama lengkap admin wajib diisi.' });
    return;
  }
  if (typeof adminPassword !== 'string' || adminPassword.length < 6) {
    res.status(400).json({ error: 'Password admin minimal 6 karakter.' });
    return;
  }
  if (doctorPassword && (typeof doctorPassword !== 'string' || doctorPassword.length < 6)) {
    res.status(400).json({ error: 'Password dokter minimal 6 karakter.' });
    return;
  }

  const outcome = bootstrapInitialStaff({
    adminUsername,
    adminName,
    adminPassword,
    doctorUsername: doctorPassword ? String(doctorUsername || 'dokter') : undefined,
    doctorName: doctorPassword ? String(doctorName || 'Dr. Francesco') : undefined,
    doctorPassword: doctorPassword || undefined,
  });

  if (!outcome.ok) {
    res.status(409).json({ error: outcome.error });
    return;
  }
  res.status(201).json({ ok: true });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Username dan password wajib diisi.' });
    return;
  }
  const auth = authenticateAndCreateSession(username, password);
  if (!auth) {
    res.status(401).json({ error: 'Username atau password salah, atau akun tidak aktif.' });
    return;
  }
  res.json(auth);
});

app.get('/api/auth/me', requireAuth(), (req: AuthenticatedRequest, res) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/logout', requireAuth(), (req: AuthenticatedRequest, res) => {
  if (req.sessionToken) {
    deleteSession(req.sessionToken);
  }
  res.json({ ok: true });
});

// Doctor & Admin Protected Dashboard Routes
app.get('/api/dashboard/stats', requireAuth('doctor', 'admin'), (_req, res) => {
  res.json(getDashboardStats());
});

app.get('/api/doctor/consultations', requireAuth('doctor', 'admin'), (req, res) => {
  const urgency = typeof req.query.urgency === 'string' ? req.query.urgency : 'Semua';
  res.json({ consultations: listAllConsultations(urgency) });
});

app.patch('/api/doctor/consultations/:id/review', requireAuth('doctor', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID konsultasi tidak valid.' });
    return;
  }
  const { review_status, doctor_notes } = req.body ?? {};
  const allowedStatuses = ['Menunggu Tinjauan', 'Terverifikasi Dokter', 'Dirujuk ke IGD / Bedah'];
  if (!allowedStatuses.includes(review_status)) {
    res.status(400).json({ error: 'Status tinjauan tidak valid.' });
    return;
  }
  updateConsultationReview(
    id,
    review_status,
    typeof doctor_notes === 'string' ? doctor_notes : '',
    req.authUser?.full_name ?? 'Dokter',
  );
  res.json({ ok: true });
});

// Doctor-only Knowledge Base CRUD (Add, Update, Delete Facts & Rules)
app.post('/api/doctor/facts', requireAuth('doctor'), (req, res) => {
  const { code, name, category, fact_type, cf_expert, description, group_label } = req.body ?? {};
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{2,12}$/.test(code.trim())) {
    res.status(400).json({ error: 'Kode gejala harus 2–12 karakter huruf/angka (misal: G012).' });
    return;
  }
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Nama gejala/fakta wajib diisi.' });
    return;
  }
  if (fact_type !== 'symptom' && fact_type !== 'etiology' && fact_type !== 'differential') {
    res.status(400).json({ error: 'Jenis fakta tidak valid.' });
    return;
  }
  let parsedCf: number | null = null;
  if (cf_expert !== null && cf_expert !== undefined && cf_expert !== '') {
    const num = Number(cf_expert);
    if (!Number.isFinite(num) || num < 0 || num > 1) {
      res.status(400).json({ error: 'Bobot CF pakar harus antara 0.0 dan 1.0.' });
      return;
    }
    parsedCf = Math.round(num * 100) / 100;
  }

  const out = createFact({
    code: code.trim().toUpperCase(),
    name,
    category: typeof category === 'string' && category.trim() ? category : 'Gejala klinis',
    fact_type,
    cf_expert: parsedCf,
    description: typeof description === 'string' ? description : '',
    group_label:
      typeof group_label === 'string' && group_label.trim()
        ? group_label
        : 'Keluhan Nyeri & Lokasi',
  });
  if (!out.ok) {
    res.status(409).json({ error: out.error });
    return;
  }
  res.status(201).json({ ok: true });
});

app.put('/api/doctor/facts/:code', requireAuth('doctor'), (req, res) => {
  const code = req.params.code.toUpperCase();
  const { name, category, fact_type, cf_expert, description, group_label } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Nama gejala/fakta wajib diisi.' });
    return;
  }
  if (fact_type !== 'symptom' && fact_type !== 'etiology' && fact_type !== 'differential') {
    res.status(400).json({ error: 'Jenis fakta tidak valid.' });
    return;
  }
  let parsedCf: number | null = null;
  if (cf_expert !== null && cf_expert !== undefined && cf_expert !== '') {
    const num = Number(cf_expert);
    if (!Number.isFinite(num) || num < 0 || num > 1) {
      res.status(400).json({ error: 'Bobot CF pakar harus antara 0.0 dan 1.0.' });
      return;
    }
    parsedCf = Math.round(num * 100) / 100;
  }

  const updated = updateFact(code, {
    name,
    category: typeof category === 'string' && category.trim() ? category : 'Gejala klinis',
    fact_type,
    cf_expert: parsedCf,
    description: typeof description === 'string' ? description : '',
    group_label:
      typeof group_label === 'string' && group_label.trim()
        ? group_label
        : 'Keluhan Nyeri & Lokasi',
  });
  if (!updated) {
    res.status(404).json({ error: 'Fakta tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});

app.patch('/api/doctor/facts/:code', requireAuth('doctor'), (req, res) => {
  const code = req.params.code.toUpperCase();
  const { cf_expert } = req.body ?? {};
  if (cf_expert !== null && cf_expert !== undefined && cf_expert !== '') {
    const val = Number(cf_expert);
    if (!Number.isFinite(val) || val < 0 || val > 1) {
      res.status(400).json({ error: 'Bobot CF pakar harus bernilai antara 0.0 dan 1.0 (atau kosong).' });
      return;
    }
    updateFactExpertCf(code, Math.round(val * 100) / 100);
  } else {
    updateFactExpertCf(code, null);
  }
  res.json({ ok: true });
});

app.delete('/api/doctor/facts/:code', requireAuth('doctor'), (req, res) => {
  const deleted = deleteFact(req.params.code);
  if (!deleted) {
    res.status(404).json({ error: 'Fakta tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/doctor/rules', requireAuth('doctor'), (req, res) => {
  const { code, disease_code, positive_premises, negative_premises, description, eval_order } =
    req.body ?? {};
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{2,12}$/.test(code.trim())) {
    res.status(400).json({ error: 'Kode aturan tidak valid (contoh: R06).' });
    return;
  }
  if (typeof disease_code !== 'string' || !disease_code.trim()) {
    res.status(400).json({ error: 'Kode kesimpulan penyakit wajib dipilih.' });
    return;
  }
  if (!Array.isArray(positive_premises) || positive_premises.length === 0) {
    res.status(400).json({ error: 'Minimal satu premis positif wajib diisi.' });
    return;
  }
  const neg = Array.isArray(negative_premises) ? negative_premises : [];
  const autoDesc =
    typeof description === 'string' && description.trim()
      ? description
      : [
          ...positive_premises.map((c: string) => c.trim().toUpperCase()),
          ...neg.map((c: string) => `NOT ${c.trim().toUpperCase()}`),
        ].join(' AND ');

  upsertRule({
    code: code.trim().toUpperCase(),
    disease_code: disease_code.trim().toUpperCase(),
    positive_premises: positive_premises.map((c: string) => c.trim().toUpperCase()),
    negative_premises: neg.map((c: string) => c.trim().toUpperCase()),
    description: autoDesc,
    eval_order: Number(eval_order) || 10,
  });
  res.status(201).json({ ok: true });
});

app.delete('/api/doctor/rules/:code', requireAuth('doctor'), (req, res) => {
  const deleted = deleteRule(req.params.code);
  if (!deleted) {
    res.status(404).json({ error: 'Aturan tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});

// Admin-only Routes
app.get('/api/admin/users', requireAuth('admin'), (_req, res) => {
  res.json({ users: listStaffUsers() });
});

app.post('/api/admin/users', requireAuth('admin'), (req, res) => {
  const { username, full_name, role, specialty, password } = req.body ?? {};
  if (typeof username !== 'string' || username.trim().length < 3) {
    res.status(400).json({ error: 'Username minimal 3 karakter.' });
    return;
  }
  if (typeof full_name !== 'string' || full_name.trim().length < 2) {
    res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
    return;
  }
  if (role !== 'admin' && role !== 'doctor') {
    res.status(400).json({ error: 'Peran harus admin atau doctor.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password minimal 6 karakter.' });
    return;
  }

  const out = createStaffUser({
    username,
    full_name,
    role,
    specialty: typeof specialty === 'string' ? specialty : '',
    password,
  });
  if (!out.ok) {
    res.status(409).json({ error: out.error });
    return;
  }
  res.status(201).json({ ok: true });
});

app.patch('/api/admin/users/:id/status', requireAuth('admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { is_active } = req.body ?? {};
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID pengguna tidak valid.' });
    return;
  }
  if (req.authUser?.id === id) {
    res.status(400).json({ error: 'Tidak dapat menonaktifkan akun Anda sendiri.' });
    return;
  }
  setStaffActiveStatus(id, is_active ? 1 : 0);
  res.json({ ok: true });
});

app.patch('/api/admin/users/:id/password', requireAuth('admin'), (req, res) => {
  const id = Number(req.params.id);
  const { password } = req.body ?? {};
  if (!Number.isInteger(id) || id <= 0 || typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }
  resetStaffPassword(id, password);
  res.json({ ok: true });
});

app.get('/api/admin/patients', requireAuth('admin', 'doctor'), (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  res.json({ patients: listPatients(q) });
});

app.patch('/api/admin/diseases/:code', requireAuth('admin', 'doctor'), (req, res) => {
  const code = req.params.code.toUpperCase();
  const { recommendation, urgency, urgency_rank } = req.body ?? {};
  if (typeof recommendation !== 'string' || typeof urgency !== 'string' || !Number.isInteger(Number(urgency_rank))) {
    res.status(400).json({ error: 'Data penyakit tidak valid.' });
    return;
  }
  updateDiseaseMetadata(code, recommendation, urgency, Number(urgency_rank));
  res.json({ ok: true });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ApendiksCare server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
