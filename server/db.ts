import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type Client, type InValue } from '@libsql/client';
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

function resolveDbClient(): { client: Client; isLocalFile: boolean } {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (tursoUrl) {
    return {
      client: createClient({
        url: tursoUrl,
        authToken: tursoToken || undefined,
      }),
      isLocalFile: tursoUrl.startsWith('file:'),
    };
  }

  if (process.env.VERCEL) {
    return {
      client: createClient({ url: 'file:/tmp/appendisitis.db' }),
      isLocalFile: true,
    };
  }

  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbFile = path.join(dataDir, 'appendisitis.db');
  return {
    client: createClient({ url: `file:${dbFile}` }),
    isLocalFile: true,
  };
}

const { client: db, isLocalFile } = resolveDbClient();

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

async function queryAll<T>(sql: string, args: InValue[] = []): Promise<T[]> {
  const res = await db.execute({ sql, args });
  return res.rows as unknown as T[];
}

async function queryOne<T>(sql: string, args: InValue[] = []): Promise<T | null> {
  const res = await db.execute({ sql, args });
  return (res.rows[0] as unknown as T) ?? null;
}

async function ensureColumn(tableName: string, columnName: string, definition: string): Promise<void> {
  const cols = await queryAll<{ name: string }>(`PRAGMA table_info(${tableName})`);
  if (!cols.some((c) => c.name === columnName)) {
    await db.execute(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

let initPromise: Promise<void> | null = null;

export function ensureDatabaseReady(): Promise<void> {
  if (!initPromise) {
    initPromise = initDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function initDatabase(): Promise<void> {
  if (isLocalFile) {
    await db.execute('PRAGMA journal_mode = WAL');
  }
  await db.execute('PRAGMA foreign_keys = ON');

  await db.executeMultiple(`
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

  await ensureColumn('sessions', 'mr_number', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('patients', 'username', 'TEXT');
  await ensureColumn('patients', 'password_hash', "TEXT NOT NULL DEFAULT ''");

  const factCountRow = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM facts');
  if (Number(factCountRow?.cnt ?? 0) === 0) {
    for (const f of INITIAL_FACTS) {
      await db.execute({
        sql: `
          INSERT INTO facts (code, name, category, fact_type, cf_expert, description, group_label)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        args: [f.code, f.name, f.category, f.fact_type, f.cf_expert, f.description, f.group_label],
      });
    }
  }

  const diseaseCountRow = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM diseases');
  if (Number(diseaseCountRow?.cnt ?? 0) === 0) {
    for (const d of INITIAL_DISEASES) {
      await db.execute({
        sql: `
          INSERT INTO diseases (code, name, urgency, urgency_rank, recommendation, clinical_note)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        args: [d.code, d.name, d.urgency, d.urgency_rank, d.recommendation, d.clinical_note],
      });
    }
  }

  const ruleCountRow = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM rules');
  if (Number(ruleCountRow?.cnt ?? 0) === 0) {
    for (const r of INITIAL_RULES) {
      await db.execute({
        sql: `
          INSERT INTO rules (code, disease_code, positive_premises, negative_premises, description, eval_order)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        args: [
          r.code,
          r.disease_code,
          JSON.stringify(r.positive_premises),
          JSON.stringify(r.negative_premises),
          r.description,
          r.eval_order,
        ],
      });
    }
  }

  const kb = await getKnowledgeBase();
  await seedPatientsFromCsv(db, kb.facts, kb.diseases, kb.rules);
}

export async function hasAnyAdmin(): Promise<boolean> {
  const row = await queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'");
  return Number(row?.cnt ?? 0) > 0;
}

export async function isUsernameTaken(username: string): Promise<boolean> {
  const uname = username.trim().toLowerCase();
  const u = await queryOne('SELECT 1 AS found FROM users WHERE username = ?', [uname]);
  if (u) return true;
  const p = await queryOne('SELECT 1 AS found FROM patients WHERE LOWER(username) = ?', [uname]);
  return Boolean(p);
}

export async function bootstrapInitialStaff(params: {
  adminUsername: string;
  adminName: string;
  adminPassword: string;
  doctorUsername?: string;
  doctorName?: string;
  doctorPassword?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (
    (await hasAnyAdmin()) ||
    (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0)
  ) {
    return { ok: false, error: 'Aktivasi awal sudah selesai atau terkunci oleh konfigurasi server.' };
  }

  const admU = params.adminUsername.trim().toLowerCase();
  if (await isUsernameTaken(admU)) {
    return { ok: false, error: 'Username admin sudah digunakan.' };
  }
  if (params.doctorUsername && params.doctorPassword) {
    const docU = params.doctorUsername.trim().toLowerCase();
    if (docU === admU || (await isUsernameTaken(docU))) {
      return { ok: false, error: 'Username dokter tidak boleh sama atau sudah digunakan.' };
    }
  }

  const now = nowIso();
  try {
    await db.execute({
      sql: `
        INSERT INTO users (username, full_name, role, specialty, password_hash, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `,
      args: [
        admU,
        params.adminName.trim(),
        'admin',
        'Administrator Sistem',
        hashPassword(params.adminPassword),
        now,
      ],
    });

    if (params.doctorUsername && params.doctorName && params.doctorPassword) {
      await db.execute({
        sql: `
          INSERT INTO users (username, full_name, role, specialty, password_hash, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, 1, ?)
        `,
        args: [
          params.doctorUsername.trim().toLowerCase(),
          params.doctorName.trim(),
          'doctor',
          'Dokter Umum / Bedah',
          hashPassword(params.doctorPassword),
          now,
        ],
      });
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function createSessionForAccount(account: AuthAccount): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
  await db.execute({
    sql: `
      INSERT INTO sessions (token, user_id, username, full_name, role, specialty, mr_number, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
      token,
      account.id,
      account.username,
      account.full_name,
      account.role,
      account.specialty,
      account.mr_number ?? '',
      expiresAt,
    ],
  });
  return token;
}

export async function authenticateAndCreateSession(
  username: string,
  password: string,
): Promise<{ token: string; user: AuthAccount; patient?: PatientRecord } | null> {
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
      return { token: await createSessionForAccount(account), user: account };
    }
  }

  const staffRow = await queryOne<StaffUser & { password_hash: string }>(
    'SELECT * FROM users WHERE username = ? AND is_active = 1',
    [uname],
  );

  if (staffRow && verifyPassword(password, staffRow.password_hash)) {
    const account: AuthAccount = {
      id: Number(staffRow.id),
      username: staffRow.username,
      full_name: staffRow.full_name,
      role: staffRow.role,
      specialty: staffRow.specialty,
    };
    return { token: await createSessionForAccount(account), user: account };
  }

  const patientRow = await queryOne<PatientRecord & { password_hash: string }>(
    'SELECT * FROM patients WHERE LOWER(username) = ?',
    [uname],
  );

  if (patientRow && patientRow.password_hash && verifyPassword(password, patientRow.password_hash)) {
    const account: AuthAccount = {
      id: Number(patientRow.id),
      username: patientRow.username,
      full_name: patientRow.full_name,
      role: 'patient',
      specialty: 'Pasien Terdaftar',
      mr_number: patientRow.mr_number,
    };
    const { password_hash: _ignored, ...safePatient } = patientRow;
    return {
      token: await createSessionForAccount(account),
      user: account,
      patient: {
        ...safePatient,
        id: Number(safePatient.id),
        age: Number(safePatient.age),
      },
    };
  }

  return null;
}

export async function getSessionByToken(token: string): Promise<AuthAccount | null> {
  const row = await queryOne<{
    token: string;
    user_id: number;
    username: string;
    full_name: string;
    role: UserRole;
    specialty: string;
    mr_number: string;
    expires_at: number;
  }>('SELECT * FROM sessions WHERE token = ?', [token]);
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
    return null;
  }
  return {
    id: Number(row.user_id),
    username: row.username,
    full_name: row.full_name,
    role: row.role,
    specialty: row.specialty,
    mr_number: row.mr_number || undefined,
  };
}

export async function deleteSession(token: string): Promise<void> {
  await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
}

export async function listStaffUsers(): Promise<StaffUser[]> {
  const rows = await queryAll<StaffUser>(
    'SELECT id, username, full_name, role, specialty, is_active, created_at FROM users ORDER BY id ASC',
  );
  return rows.map((r) => ({
    ...r,
    id: Number(r.id),
    is_active: Number(r.is_active),
  }));
}

export async function createStaffUser(params: {
  username: string;
  full_name: string;
  role: StaffRole;
  specialty: string;
  password: string;
}): Promise<{ ok: boolean; error?: string }> {
  const uname = params.username.trim().toLowerCase();
  if (await isUsernameTaken(uname)) {
    return { ok: false, error: 'Username sudah terdaftar.' };
  }
  try {
    await db.execute({
      sql: `
        INSERT INTO users (username, full_name, role, specialty, password_hash, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `,
      args: [
        uname,
        params.full_name.trim(),
        params.role,
        params.specialty.trim(),
        hashPassword(params.password),
        nowIso(),
      ],
    });
    return { ok: true };
  } catch {
    return { ok: false, error: 'Username sudah terdaftar.' };
  }
}

export async function setStaffActiveStatus(userId: number, isActive: number): Promise<void> {
  await db.execute({
    sql: 'UPDATE users SET is_active = ? WHERE id = ?',
    args: [isActive, userId],
  });
}

export async function resetStaffPassword(userId: number, newPassword: string): Promise<void> {
  await db.execute({
    sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
    args: [hashPassword(newPassword), userId],
  });
}

export async function registerPatient(params: {
  username: string;
  password: string;
  full_name: string;
  age: number;
  gender: string;
  phone: string;
  address: string;
  medical_history: string;
  mr_number?: string;
}): Promise<{ ok: true; patient: PatientRecord } | { ok: false; error: string }> {
  const uname = params.username.trim().toLowerCase();
  if (await isUsernameTaken(uname)) {
    return { ok: false, error: 'Username sudah digunakan. Pilih username lain.' };
  }

  const now = new Date();
  const dateTag = now.toISOString().slice(2, 10).replace(/-/g, '');
  const mrCode =
    params.mr_number && params.mr_number.trim().length > 0
      ? params.mr_number.trim().toUpperCase()
      : `RM-${dateTag}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  try {
    await db.execute({
      sql: `
        INSERT INTO patients (
          mr_number, username, password_hash, full_name, age, gender, phone, address, medical_history, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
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
      ],
    });

    const row = await queryOne<PatientRecord>(
      'SELECT id, mr_number, username, full_name, age, gender, phone, address, medical_history, created_at FROM patients WHERE mr_number = ?',
      [mrCode],
    );
    if (!row) {
      return { ok: false, error: 'Gagal membaca data pasien baru.' };
    }

    return {
      ok: true,
      patient: { ...row, id: Number(row.id), age: Number(row.age) },
    };
  } catch {
    return { ok: false, error: 'Nomor Rekam Medis atau username sudah terdaftar.' };
  }
}

export async function getPatientById(id: number): Promise<PatientRecord | null> {
  const row = await queryOne<PatientRecord>(
    'SELECT id, mr_number, username, full_name, age, gender, phone, address, medical_history, created_at FROM patients WHERE id = ?',
    [id],
  );
  if (!row) return null;
  return { ...row, id: Number(row.id), age: Number(row.age) };
}

export async function listPatients(query = ''): Promise<PatientRecord[]> {
  const trimmed = query.trim();
  const rows = trimmed
    ? await queryAll<PatientRecord>(
        'SELECT id, mr_number, username, full_name, age, gender, phone, address, medical_history, created_at FROM patients WHERE mr_number LIKE ? OR username LIKE ? OR full_name LIKE ? OR phone LIKE ? ORDER BY id DESC',
        [`%${trimmed}%`, `%${trimmed}%`, `%${trimmed}%`, `%${trimmed}%`],
      )
    : await queryAll<PatientRecord>(
        'SELECT id, mr_number, username, full_name, age, gender, phone, address, medical_history, created_at FROM patients ORDER BY id DESC',
      );
  return rows.map((r) => ({ ...r, id: Number(r.id), age: Number(r.age) }));
}

export async function getKnowledgeBase(): Promise<{
  facts: FactItem[];
  diseases: DiseaseItem[];
  rules: RuleItem[];
}> {
  const factsRaw = await queryAll<FactItem>('SELECT * FROM facts ORDER BY code ASC');
  const facts = factsRaw.map((f) => ({
    ...f,
    cf_expert: f.cf_expert === null || f.cf_expert === undefined ? null : Number(f.cf_expert),
  }));

  const diseasesRaw = await queryAll<DiseaseItem>('SELECT * FROM diseases ORDER BY urgency_rank ASC');
  const diseases = diseasesRaw.map((d) => ({
    ...d,
    urgency_rank: Number(d.urgency_rank),
  }));

  const rulesRaw = await queryAll<{
    code: string;
    disease_code: string;
    positive_premises: string;
    negative_premises: string;
    description: string;
    eval_order: number;
  }>('SELECT * FROM rules ORDER BY eval_order ASC');

  const rules: RuleItem[] = rulesRaw.map((r) => ({
    code: r.code,
    disease_code: r.disease_code,
    positive_premises: JSON.parse(r.positive_premises) as string[],
    negative_premises: JSON.parse(r.negative_premises) as string[],
    description: r.description,
    eval_order: Number(r.eval_order),
  }));

  return { facts, diseases, rules };
}

export async function createFact(fact: FactItem): Promise<{ ok: boolean; error?: string }> {
  try {
    await db.execute({
      sql: `
        INSERT INTO facts (code, name, category, fact_type, cf_expert, description, group_label)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        fact.code.trim().toUpperCase(),
        fact.name.trim(),
        fact.category.trim(),
        fact.fact_type,
        fact.cf_expert,
        fact.description.trim(),
        fact.group_label.trim(),
      ],
    });
    return { ok: true };
  } catch {
    return { ok: false, error: `Kode fakta ${fact.code} sudah ada.` };
  }
}

export async function updateFact(code: string, fact: Omit<FactItem, 'code'>): Promise<boolean> {
  const res = await db.execute({
    sql: `
      UPDATE facts
      SET name = ?, category = ?, fact_type = ?, cf_expert = ?, description = ?, group_label = ?
      WHERE code = ?
    `,
    args: [
      fact.name.trim(),
      fact.category.trim(),
      fact.fact_type,
      fact.cf_expert,
      fact.description.trim(),
      fact.group_label.trim(),
      code.trim().toUpperCase(),
    ],
  });
  return res.rowsAffected > 0;
}

export async function updateFactExpertCf(code: string, cfExpert: number | null): Promise<void> {
  await db.execute({
    sql: 'UPDATE facts SET cf_expert = ? WHERE code = ?',
    args: [cfExpert, code.trim().toUpperCase()],
  });
}

export async function deleteFact(code: string): Promise<boolean> {
  const res = await db.execute({
    sql: 'DELETE FROM facts WHERE code = ?',
    args: [code.trim().toUpperCase()],
  });
  return res.rowsAffected > 0;
}

export async function upsertRule(rule: RuleItem): Promise<void> {
  await db.execute({
    sql: `
      INSERT INTO rules (code, disease_code, positive_premises, negative_premises, description, eval_order)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        disease_code = excluded.disease_code,
        positive_premises = excluded.positive_premises,
        negative_premises = excluded.negative_premises,
        description = excluded.description,
        eval_order = excluded.eval_order
    `,
    args: [
      rule.code.trim().toUpperCase(),
      rule.disease_code.trim().toUpperCase(),
      JSON.stringify(rule.positive_premises),
      JSON.stringify(rule.negative_premises),
      rule.description.trim(),
      rule.eval_order,
    ],
  });
}

export async function deleteRule(code: string): Promise<boolean> {
  const res = await db.execute({
    sql: 'DELETE FROM rules WHERE code = ?',
    args: [code.trim().toUpperCase()],
  });
  return res.rowsAffected > 0;
}

export async function updateDiseaseMetadata(
  code: string,
  recommendation: string,
  urgency: string,
  urgencyRank: number,
): Promise<void> {
  await db.execute({
    sql: 'UPDATE diseases SET recommendation = ?, urgency = ?, urgency_rank = ? WHERE code = ?',
    args: [recommendation.trim(), urgency.trim(), urgencyRank, code],
  });
}

function normalizeConsultation(c: ConsultationRecord): ConsultationRecord {
  return {
    ...c,
    id: Number(c.id),
    patient_id: Number(c.patient_id),
    age: c.age !== undefined ? Number(c.age) : undefined,
    cf_interview: Number(c.cf_interview),
    cf_uniform: Number(c.cf_uniform),
  };
}

export async function saveConsultation(
  patientId: number,
  selectedFacts: Record<string, number>,
  result: InferenceResult,
): Promise<ConsultationRecord> {
  const dateTag = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const consultCode = `KNS-${dateTag}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  await db.execute({
    sql: `
      INSERT INTO consultations (
        consult_code, patient_id, selected_facts_json,
        primary_disease_code, primary_disease_name, urgency,
        cf_interview, cf_uniform, result_json, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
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
    ],
  });

  const row = await queryOne<ConsultationRecord>(
    `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
     FROM consultations c JOIN patients p ON p.id = c.patient_id
     WHERE c.consult_code = ?`,
    [consultCode],
  );
  return normalizeConsultation(row!);
}

export async function listConsultationsByPatientId(patientId: number): Promise<ConsultationRecord[]> {
  const rows = await queryAll<ConsultationRecord>(
    `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
     FROM consultations c JOIN patients p ON p.id = c.patient_id
     WHERE c.patient_id = ?
     ORDER BY c.id DESC`,
    [patientId],
  );
  return rows.map(normalizeConsultation);
}

export async function lookupConsultations(query: string): Promise<ConsultationRecord[]> {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  const rows = await queryAll<ConsultationRecord>(
    `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
     FROM consultations c JOIN patients p ON p.id = c.patient_id
     WHERE UPPER(c.consult_code) = ? OR UPPER(p.mr_number) = ?
     ORDER BY c.id DESC`,
    [q, q],
  );
  return rows.map(normalizeConsultation);
}

export async function listAllConsultations(urgencyFilter = 'Semua'): Promise<ConsultationRecord[]> {
  const rows =
    urgencyFilter && urgencyFilter !== 'Semua'
      ? await queryAll<ConsultationRecord>(
          `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
           FROM consultations c JOIN patients p ON p.id = c.patient_id
           WHERE c.urgency = ?
           ORDER BY c.id DESC`,
          [urgencyFilter],
        )
      : await queryAll<ConsultationRecord>(
          `SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
           FROM consultations c JOIN patients p ON p.id = c.patient_id
           ORDER BY c.id DESC`,
        );
  return rows.map(normalizeConsultation);
}

export async function updateConsultationReview(
  id: number,
  reviewStatus: string,
  doctorNotes: string,
  reviewerName: string,
): Promise<void> {
  await db.execute({
    sql: `
      UPDATE consultations
      SET review_status = ?, doctor_notes = ?, reviewed_by = ?, reviewed_at = ?
      WHERE id = ?
    `,
    args: [reviewStatus, doctorNotes.trim(), reviewerName, nowIso(), id],
  });
}

export async function getDashboardStats(): Promise<{
  totalPatients: number;
  totalConsultations: number;
  emergencyCount: number;
  pendingReviewCount: number;
  byDisease: Array<{ name: string; code: string; count: number }>;
  byUrgency: Array<{ urgency: string; count: number }>;
}> {
  const pRow = await queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM patients');
  const cRow = await queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM consultations');
  const eRow = await queryOne<{ c: number }>(
    "SELECT COUNT(*) AS c FROM consultations WHERE urgency IN ('Darurat CITO', 'Darurat sedang')",
  );
  const rRow = await queryOne<{ c: number }>(
    "SELECT COUNT(*) AS c FROM consultations WHERE review_status = 'Menunggu Tinjauan'",
  );

  const byDiseaseRaw = await queryAll<{ name: string; code: string; count: number }>(
    `SELECT primary_disease_code AS code, primary_disease_name AS name, COUNT(*) AS count
     FROM consultations GROUP BY primary_disease_code, primary_disease_name ORDER BY count DESC`,
  );
  const byUrgencyRaw = await queryAll<{ urgency: string; count: number }>(
    `SELECT urgency, COUNT(*) AS count
     FROM consultations GROUP BY urgency ORDER BY count DESC`,
  );

  return {
    totalPatients: Number(pRow?.c ?? 0),
    totalConsultations: Number(cRow?.c ?? 0),
    emergencyCount: Number(eRow?.c ?? 0),
    pendingReviewCount: Number(rRow?.c ?? 0),
    byDisease: byDiseaseRaw.map((d) => ({ ...d, count: Number(d.count) })),
    byUrgency: byUrgencyRaw.map((u) => ({ ...u, count: Number(u.count) })),
  };
}
