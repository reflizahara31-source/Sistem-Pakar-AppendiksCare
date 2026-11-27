import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  INITIAL_DISEASES,
  INITIAL_FACTS,
  INITIAL_RULES,
  type DiseaseItem,
  type FactItem,
  type RuleItem,
} from './knowledgeBase.ts';
import type { InferenceResult } from './inference.ts';
import { seedPatientsFromCsv } from './seedCsvPatients.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_FILE = path.join(DATA_DIR, 'appendisitis.db');
const db = new DatabaseSync(DB_FILE);

export type UserRole = 'admin' | 'doctor' | 'patient';
export type StaffRole = 'admin' | 'doctor';

export interface AuthAccount {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  specialty: string;
  mr_number?: string;
}

export interface StaffUser {
  id: number;
  username: string;
  full_name: string;
  role: StaffRole;
  specialty: string;
  is_active: number;
  created_at: string;
}

export interface PatientRecord {
  id: number;
  mr_number: string;
  username: string;
  full_name: string;
  age: number;
  gender: string;
  phone: string;
  address: string;
  medical_history: string;
  created_at: string;
}

export interface ConsultationRecord {
  id: number;
  consult_code: string;
  patient_id: number;
  mr_number?: string;
  patient_name?: string;
  age?: number;
  gender?: string;
  phone?: string;
  selected_facts_json: string;
  primary_disease_code: string;
  primary_disease_name: string;
  urgency: string;
  cf_interview: number;
  cf_uniform: number;
  result_json: string;
  review_status: string;
  doctor_notes: string;
  reviewed_by: string;
  reviewed_at: string;
  created_at: string;
}

function nowIso(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

export function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const computed = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function ensureColumn(tableName: string, columnName: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'doctor')),
      specialty TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      username TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      specialty TEXT NOT NULL,
      mr_number TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mr_number TEXT UNIQUE NOT NULL,
      username TEXT UNIQUE,
      password_hash TEXT NOT NULL DEFAULT '',
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      medical_history TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS facts (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      fact_type TEXT NOT NULL,
      cf_expert REAL,
      description TEXT NOT NULL,
      group_label TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diseases (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      urgency TEXT NOT NULL,
      urgency_rank INTEGER NOT NULL,
      recommendation TEXT NOT NULL,
      clinical_note TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rules (
      code TEXT PRIMARY KEY,
      disease_code TEXT NOT NULL,
      positive_premises TEXT NOT NULL,
      negative_premises TEXT NOT NULL,
      description TEXT NOT NULL,
      eval_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      consult_code TEXT UNIQUE NOT NULL,
      patient_id INTEGER NOT NULL,
      selected_facts_json TEXT NOT NULL,
      primary_disease_code TEXT NOT NULL,
      primary_disease_name TEXT NOT NULL,
      urgency TEXT NOT NULL,
      cf_interview REAL NOT NULL,
      cf_uniform REAL NOT NULL,
      result_json TEXT NOT NULL,
      review_status TEXT NOT NULL DEFAULT 'Menunggu Tinjauan',
      doctor_notes TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY(patient_id) REFERENCES patients(id)
    );
  `);

  // Safe migrations for existing DBs
  ensureColumn('sessions', 'mr_number', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('patients', 'username', 'TEXT');
  ensureColumn('patients', 'password_hash', "TEXT NOT NULL DEFAULT ''");

  const factCount = (db.prepare('SELECT COUNT(*) AS cnt FROM facts').get() as { cnt: number }).cnt;
  if (factCount === 0) {
    const insertFact = db.prepare(`
      INSERT INTO facts (code, name, category, fact_type, cf_expert, description, group_label)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const f of INITIAL_FACTS) {
      insertFact.run(f.code, f.name, f.category, f.fact_type, f.cf_expert, f.description, f.group_label);
    }
  }

  const diseaseCount = (db.prepare('SELECT COUNT(*) AS cnt FROM diseases').get() as { cnt: number }).cnt;
  if (diseaseCount === 0) {
    const insertDisease = db.prepare(`
      INSERT INTO diseases (code, name, urgency, urgency_rank, recommendation, clinical_note)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const d of INITIAL_DISEASES) {
      insertDisease.run(d.code, d.name, d.urgency, d.urgency_rank, d.recommendation, d.clinical_note);
    }
  }

  const ruleCount = (db.prepare('SELECT COUNT(*) AS cnt FROM rules').get() as { cnt: number }).cnt;
  if (ruleCount === 0) {
    const insertRule = db.prepare(`
      INSERT INTO rules (code, disease_code, positive_premises, negative_premises, description, eval_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const r of INITIAL_RULES) {
      insertRule.run(
        r.code,
        r.disease_code,
        JSON.stringify(r.positive_premises),
        JSON.stringify(r.negative_premises),
        r.description,
        r.eval_order,
      );
    }
  }

  const kb = getKnowledgeBase();
  seedPatientsFromCsv(db, kb.facts, kb.diseases, kb.rules);
}

export function hasAnyAdmin(): boolean {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
  return row.cnt > 0;
}

export function isUsernameTaken(username: string): boolean {
  const uname = username.trim().toLowerCase();
  const u = db.prepare('SELECT 1 FROM users WHERE username = ?').get(uname);
  if (u) return true;
  const p = db.prepare('SELECT 1 FROM patients WHERE LOWER(username) = ?').get(uname);
  return Boolean(p);
}

export function bootstrapInitialStaff(params: {
  adminUsername: string;
  adminName: string;
  adminPassword: string;
  doctorUsername?: string;
  doctorName?: string;
  doctorPassword?: string;
}): { ok: boolean; error?: string } {
  if (hasAnyAdmin() || (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0)) {
    return { ok: false, error: 'Aktivasi awal sudah selesai atau terkunci oleh konfigurasi server.' };
  }

  const admU = params.adminUsername.trim().toLowerCase();
  if (isUsernameTaken(admU)) {
    return { ok: false, error: 'Username admin sudah digunakan.' };
  }
  if (params.doctorUsername && params.doctorPassword) {
    const docU = params.doctorUsername.trim().toLowerCase();
    if (docU === admU || isUsernameTaken(docU)) {
      return { ok: false, error: 'Username dokter tidak boleh sama atau sudah digunakan.' };
    }
  }

  const now = nowIso();
  const insertUser = db.prepare(`
    INSERT INTO users (username, full_name, role, specialty, password_hash, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  try {
    insertUser.run(
      admU,
      params.adminName.trim(),
      'admin',
      'Administrator Sistem',
      hashPassword(params.adminPassword),
      now,
    );

    if (params.doctorUsername && params.doctorName && params.doctorPassword) {
      insertUser.run(
        params.doctorUsername.trim().toLowerCase(),
        params.doctorName.trim(),
        'doctor',
        'Dokter Umum / Bedah',
        hashPassword(params.doctorPassword),
        now,
      );
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export function createSessionForAccount(account: AuthAccount): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
  db.prepare(`
    INSERT INTO sessions (token, user_id, username, full_name, role, specialty, mr_number, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    token,
    account.id,
    account.username,
    account.full_name,
    account.role,
    account.specialty,
    account.mr_number ?? '',
    expiresAt,
  );
  return token;
}

export function authenticateAndCreateSession(
  username: string,
  password: string,
): { token: string; user: AuthAccount; patient?: PatientRecord } | null {
  const uname = username.trim().toLowerCase();
  const envAdminPass = process.env.ADMIN_PASSCODE?.trim();

  if (uname === 'admin' && envAdminPass) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envAdminPass, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const account: AuthAccount = {
        id: 0,
        username: 'admin',
        full_name: 'Administrator Utama',
        role: 'admin',
        specialty: 'Administrator Sistem',
      };
      return { token: createSessionForAccount(account), user: account };
    }
  }

  // Check staff users (admin & doctor)
  const staffRow = db
    .prepare('SELECT * FROM users WHERE username = ? AND is_active = 1')
    .get(uname) as (StaffUser & { password_hash: string }) | undefined;

  if (staffRow && verifyPassword(password, staffRow.password_hash)) {
    const account: AuthAccount = {
      id: staffRow.id,
      username: staffRow.username,
      full_name: staffRow.full_name,
      role: staffRow.role,
      specialty: staffRow.specialty,
    };
    return { token: createSessionForAccount(account), user: account };
  }

  // Check registered patients
  const patientRow = db
    .prepare('SELECT * FROM patients WHERE LOWER(username) = ?')
    .get(uname) as (PatientRecord & { password_hash: string }) | undefined;

  if (patientRow && patientRow.password_hash && verifyPassword(password, patientRow.password_hash)) {
    const account: AuthAccount = {
      id: patientRow.id,
      username: patientRow.username,
      full_name: patientRow.full_name,
      role: 'patient',
      specialty: 'Pasien Terdaftar',
      mr_number: patientRow.mr_number,
    };
    const { password_hash: _ignored, ...safePatient } = patientRow;
    return {
      token: createSessionForAccount(account),
      user: account,
      patient: safePatient,
    };
  }

  return null;
}

export function getSessionByToken(token: string): AuthAccount | null {
  const row = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token) as
    | {
        token: string;
        user_id: number;
        username: string;
        full_name: string;
        role: UserRole;
        specialty: string;
        mr_number: string;
        expires_at: number;
      }
    | undefined;
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return {
    id: row.user_id,
    username: row.username,
    full_name: row.full_name,
    role: row.role,
    specialty: row.specialty,
    mr_number: row.mr_number || undefined,
  };
}

export function deleteSession(token: string): void {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function listStaffUsers(): StaffUser[] {
  return db
    .prepare('SELECT id, username, full_name, role, specialty, is_active, created_at FROM users ORDER BY id ASC')
    .all() as unknown as StaffUser[];
}

export function createStaffUser(params: {
  username: string;
  full_name: string;
  role: StaffRole;
  specialty: string;
  password: string;
}): { ok: boolean; error?: string } {
  const uname = params.username.trim().toLowerCase();
  if (isUsernameTaken(uname)) {
    return { ok: false, error: 'Username sudah terdaftar.' };
  }
  try {
    db.prepare(`
      INSERT INTO users (username, full_name, role, specialty, password_hash, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(
      uname,
      params.full_name.trim(),
      params.role,
      params.specialty.trim(),
      hashPassword(params.password),
      nowIso(),
    );
    return { ok: true };
  } catch {
    return { ok: false, error: 'Username sudah terdaftar.' };
  }
}

export function setStaffActiveStatus(userId: number, isActive: number): void {
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive, userId);
}

export function resetStaffPassword(userId: number, newPassword: string): void {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), userId);
}

export function registerPatient(params: {
  username: string;
  password: string;
  full_name: string;
  age: number;
  gender: string;
  phone: string;
  address: string;
  medical_history: string;
  mr_number?: string;
}): { ok: true; patient: PatientRecord } | { ok: false; error: string } {
  const uname = params.username.trim().toLowerCase();
  if (isUsernameTaken(uname)) {
    return { ok: false, error: 'Username sudah digunakan. Pilih username lain.' };
  }

  const now = new Date();
  const dateTag = now.toISOString().slice(2, 10).replace(/-/g, '');
  const mrCode =
    params.mr_number && params.mr_number.trim().length > 0
      ? params.mr_number.trim().toUpperCase()
      : `RM-${dateTag}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  try {
    db.prepare(`
      INSERT INTO patients (
        mr_number, username, password_hash, full_name, age, gender, phone, address, medical_history, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      mrCode,
      uname,
      hashPassword(params.password),
      params.full_name.trim(),
      params.age,
      params.gender,
      params.phone.trim(),
      params.address.trim(),
      params.medical_history.trim(),
      nowIso(),
    );

    const row = db
      .prepare(
        'SELECT id, mr_number, username, full_name, age, gender, phone, address, medical_history, created_at FROM patients WHERE mr_number = ?',
      )
      .get(mrCode) as unknown as PatientRecord;

    return { ok: true, patient: row };
  } catch {
    return { ok: false, error: 'Nomor Rekam Medis atau username sudah terdaftar.' };
  }
}

export function getPatientById(id: number): PatientRecord | null {
  const row = db
    .prepare(
      'SELECT id, mr_number, username, full_name, age, gender, phone, address, medical_history, created_at FROM patients WHERE id = ?',
    )
    .get(id);
  return (row as unknown as PatientRecord) ?? null;
}

export function listPatients(query = ''): PatientRecord[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return db
      .prepare(
        'SELECT id, mr_number, username, full_name, age, gender, phone, address, medical_history, created_at FROM patients ORDER BY id DESC',
      )
      .all() as unknown as PatientRecord[];
  }
  const like = `%${trimmed}%`;
  return db
    .prepare(
      'SELECT id, mr_number, username, full_name, age, gender, phone, address, medical_history, created_at FROM patients WHERE mr_number LIKE ? OR username LIKE ? OR full_name LIKE ? OR phone LIKE ? ORDER BY id DESC',
    )
    .all(like, like, like, like) as unknown as PatientRecord[];
}

export function getKnowledgeBase(): { facts: FactItem[]; diseases: DiseaseItem[]; rules: RuleItem[] } {
  const facts = db.prepare('SELECT * FROM facts ORDER BY code ASC').all() as unknown as FactItem[];
  const diseases = db
    .prepare('SELECT * FROM diseases ORDER BY urgency_rank ASC')
    .all() as unknown as DiseaseItem[];
  const rulesRaw = db.prepare('SELECT * FROM rules ORDER BY eval_order ASC').all() as unknown as Array<{
    code: string;
    disease_code: string;
    positive_premises: string;
    negative_premises: string;
    description: string;
    eval_order: number;
  }>;

  const rules: RuleItem[] = rulesRaw.map((r) => ({
    code: r.code,
    disease_code: r.disease_code,
    positive_premises: JSON.parse(r.positive_premises) as string[],
    negative_premises: JSON.parse(r.negative_premises) as string[],
    description: r.description,
    eval_order: r.eval_order,
  }));

  return { facts, diseases, rules };
}

export function createFact(fact: FactItem): { ok: boolean; error?: string } {
  try {
    db.prepare(`
      INSERT INTO facts (code, name, category, fact_type, cf_expert, description, group_label)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      fact.code.trim().toUpperCase(),
      fact.name.trim(),
      fact.category.trim(),
      fact.fact_type,
      fact.cf_expert,
      fact.description.trim(),
      fact.group_label.trim(),
    );
    return { ok: true };
  } catch {
    return { ok: false, error: `Kode fakta ${fact.code} sudah ada.` };
  }
}

export function updateFact(code: string, fact: Omit<FactItem, 'code'>): boolean {
  const res = db
    .prepare(`
      UPDATE facts
      SET name = ?, category = ?, fact_type = ?, cf_expert = ?, description = ?, group_label = ?
      WHERE code = ?
    `)
    .run(
      fact.name.trim(),
      fact.category.trim(),
      fact.fact_type,
      fact.cf_expert,
      fact.description.trim(),
      fact.group_label.trim(),
      code.trim().toUpperCase(),
    );
  return res.changes > 0;
}

export function updateFactExpertCf(code: string, cfExpert: number | null): void {
  db.prepare('UPDATE facts SET cf_expert = ? WHERE code = ?').run(cfExpert, code.trim().toUpperCase());
}

export function deleteFact(code: string): boolean {
  const res = db.prepare('DELETE FROM facts WHERE code = ?').run(code.trim().toUpperCase());
  return res.changes > 0;
}

export function upsertRule(rule: RuleItem): void {
  db.prepare(`
    INSERT INTO rules (code, disease_code, positive_premises, negative_premises, description, eval_order)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
      disease_code = excluded.disease_code,
      positive_premises = excluded.positive_premises,
      negative_premises = excluded.negative_premises,
      description = excluded.description,
      eval_order = excluded.eval_order
  `).run(
    rule.code.trim().toUpperCase(),
    rule.disease_code.trim().toUpperCase(),
    JSON.stringify(rule.positive_premises),
    JSON.stringify(rule.negative_premises),
    rule.description.trim(),
    rule.eval_order,
  );
}

export function deleteRule(code: string): boolean {
  const res = db.prepare('DELETE FROM rules WHERE code = ?').run(code.trim().toUpperCase());
  return res.changes > 0;
}

export function updateDiseaseMetadata(
  code: string,
  recommendation: string,
  urgency: string,
  urgencyRank: number,
): void {
  db.prepare('UPDATE diseases SET recommendation = ?, urgency = ?, urgency_rank = ? WHERE code = ?').run(
    recommendation.trim(),
    urgency.trim(),
    urgencyRank,
    code,
  );
}

export function saveConsultation(
  patientId: number,
  selectedFacts: Record<string, number>,
  result: InferenceResult,
): ConsultationRecord {
  const dateTag = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const consultCode = `KNS-${dateTag}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  db.prepare(`
    INSERT INTO consultations (
      consult_code, patient_id, selected_facts_json,
      primary_disease_code, primary_disease_name, urgency,
      cf_interview, cf_uniform, result_json, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    consultCode,
    patientId,
    JSON.stringify(selectedFacts),
    result.primary.disease_code,
    result.primary.disease_name,
    result.primary.urgency,
    result.primary.cf_interview,
    result.primary.cf_uniform,
    JSON.stringify(result),
    nowIso(),
  );

  return db
    .prepare(
      `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
       FROM consultations c JOIN patients p ON p.id = c.patient_id
       WHERE c.consult_code = ?`,
    )
    .get(consultCode) as unknown as ConsultationRecord;
}

export function listConsultationsByPatientId(patientId: number): ConsultationRecord[] {
  return db
    .prepare(
      `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
       FROM consultations c JOIN patients p ON p.id = c.patient_id
       WHERE c.patient_id = ?
       ORDER BY c.id DESC`,
    )
    .all(patientId) as unknown as ConsultationRecord[];
}

export function lookupConsultations(query: string): ConsultationRecord[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  return db
    .prepare(
      `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
       FROM consultations c JOIN patients p ON p.id = c.patient_id
       WHERE UPPER(c.consult_code) = ? OR UPPER(p.mr_number) = ?
       ORDER BY c.id DESC`,
    )
    .all(q, q) as unknown as ConsultationRecord[];
}

export function listAllConsultations(urgencyFilter = 'Semua'): ConsultationRecord[] {
  if (urgencyFilter && urgencyFilter !== 'Semua') {
    return db
      .prepare(
        `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
         FROM consultations c JOIN patients p ON p.id = c.patient_id
         WHERE c.urgency = ?
         ORDER BY c.id DESC`,
      )
      .all(urgencyFilter) as unknown as ConsultationRecord[];
  }
  return db
    .prepare(
      `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
       FROM consultations c JOIN patients p ON p.id = c.patient_id
       ORDER BY c.id DESC`,
    )
    .all() as unknown as ConsultationRecord[];
}

export function updateConsultationReview(
  id: number,
  reviewStatus: string,
  doctorNotes: string,
  reviewerName: string,
): void {
  db.prepare(`
    UPDATE consultations
    SET review_status = ?, doctor_notes = ?, reviewed_by = ?, reviewed_at = ?
    WHERE id = ?
  `).run(reviewStatus, doctorNotes.trim(), reviewerName, nowIso(), id);
}

export function getDashboardStats(): {
  totalPatients: number;
  totalConsultations: number;
  emergencyCount: number;
  pendingReviewCount: number;
  byDisease: Array<{ name: string; code: string; count: number }>;
  byUrgency: Array<{ urgency: string; count: number }>;
} {
  const totalPatients = (db.prepare('SELECT COUNT(*) AS c FROM patients').get() as { c: number }).c;
  const totalConsultations = (db.prepare('SELECT COUNT(*) AS c FROM consultations').get() as { c: number }).c;
  const emergencyCount = (
    db
      .prepare("SELECT COUNT(*) AS c FROM consultations WHERE urgency IN ('Darurat CITO', 'Darurat sedang')")
      .get() as { c: number }
  ).c;
  const pendingReviewCount = (
    db
      .prepare("SELECT COUNT(*) AS c FROM consultations WHERE review_status = 'Menunggu Tinjauan'")
      .get() as { c: number }
  ).c;

  const byDisease = db
    .prepare(
      `SELECT primary_disease_code AS code, primary_disease_name AS name, COUNT(*) AS count
       FROM consultations GROUP BY primary_disease_code, primary_disease_name ORDER BY count DESC`,
    )
    .all() as unknown as Array<{ name: string; code: string; count: number }>;

  const byUrgency = db
    .prepare(
      `SELECT urgency, COUNT(*) AS count
       FROM consultations GROUP BY urgency ORDER BY count DESC`,
    )
    .all() as unknown as Array<{ urgency: string; count: number }>;

  return {
    totalPatients,
    totalConsultations,
    emergencyCount,
    pendingReviewCount,
    byDisease,
    byUrgency,
  };
}
