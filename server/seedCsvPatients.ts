import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { evaluateInference } from './inference.ts';
import type { DiseaseItem, FactItem, RuleItem } from './knowledgeBase.ts';

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseIndonesianTimestamp(ts: string): string {
  // Format: "11/10/2026 9:37:03" -> DD/MM/YYYY H:MM:SS
  const parts = ts.trim().split(/\s+/);
  if (parts.length !== 2) return '2026-10-13 12:00:00';
  const [d, m, y] = parts[0].split('/');
  const [hh, mm, ss] = parts[1].split(':');
  if (!d || !m || !y) return '2026-10-13 12:00:00';
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')} ${(hh || '00').padStart(2, '0')}:${(mm || '00').padStart(2, '0')}:${(ss || '00').padStart(2, '0')}`;
}

function slugUsername(name: string, index: number): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || `pasien_${index}`;
}

function mapRowToFacts(cols: string[]): Record<string, number> {
  const g01 = cols[4] ?? '';
  const g02 = cols[5] ?? '';
  const g03 = cols[6] ?? '';
  const g04 = cols[7] ?? '';
  const g05 = cols[8] ?? '';
  const f01 = cols[9] ?? '';
  const f02 = cols[10] ?? '';
  const f03 = cols[11] ?? '';
  const x01 = cols[12] ?? '';
  const x02 = cols[13] ?? '';

  const selected: Record<string, number> = {};

  // [G01] Nyeri ulu hati / berpindah ke perut kanan bawah
  if (g01.includes('hanya di ulu hati')) {
    selected.G001 = 0.8;
  } else if (g01.includes('berpindah ke perut kanan bawah')) {
    selected.G001 = 0.8;
    selected.G002 = 0.8;
  }

  // [G02] Sifat nyeri kanan bawah
  if (g02.includes('menetap di satu titik kanan bawah')) {
    selected.G003 = 0.9;
  } else if (g02.includes('hilang-timbul') || g02.includes('lebih dari 2 minggu')) {
    selected.G011 = 0.8;
  }

  // [G03] Nyeri tekan / lepas kanan bawah
  if (g03.includes('makin sakit/nyut-nyutan')) {
    selected.G004 = 0.9;
  }

  // [G04] Perut tegang / kaku seperti papan
  if (g04.trim().toLowerCase() === 'ya') {
    selected.G010 = 0.9;
  }

  // [G05] Gejala penyerta (multi-select)
  if (g05.includes('Mual dan/atau muntah')) {
    selected.G005 = 0.8;
  }
  if (g05.includes('Kehilangan nafsu makan')) {
    selected.G006 = 0.8;
  }
  if (g05.includes('Demam ringan')) {
    selected.G007 = 0.8;
  }
  if (g05.includes('Demam tinggi')) {
    selected.G008 = 0.9;
  }

  // [F01] Pola makan rendah serat / tertelan biji-bijian
  if (f01.includes('Jarang mengonsumsi makanan berserat') || f01.includes('tertelan biji')) {
    selected.F001 = 0.8;
  }

  // [F02] Infeksi pencernaan / flu berat sebelumnya
  if (f02.trim().toLowerCase() === 'ya') {
    selected.F002 = 0.8;
  }

  // [F03] Riwayat cacingan / penyakit usus lain
  if (f03.trim().toLowerCase() === 'ya') {
    selected.F003 = 0.8;
  }

  // [X01] Mereda setelah antasida
  if (x01.includes('mereda/hilang total')) {
    selected.X001 = 0.8;
  }

  // [X02] Berhubungan dengan siklus haid / saluran kencing
  if (x02.includes('siklus haid') || x02.includes('tanggal haid') || x02.includes('saluran kencing')) {
    selected.X002 = 0.8;
  }

  return selected;
}

export function seedPatientsFromCsv(
  db: DatabaseSync,
  facts: FactItem[],
  diseases: DiseaseItem[],
  rules: RuleItem[],
): void {
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Kuesioner_Observasi_Gejala___Penyebab_Usus_Buntu__Appendisitis___Jawaban__2e471fe8',
  );
  if (!fs.existsSync(csvPath)) {
    return;
  }

  const raw = fs.readFileSync(csvPath, 'utf8').trim();
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return;

  const insertPatient = db.prepare(`
    INSERT OR IGNORE INTO patients (
      mr_number, username, password_hash, full_name, age, gender, phone, address, medical_history, created_at
    )
    VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?)
  `);

  const getPatientByMr = db.prepare('SELECT id FROM patients WHERE mr_number = ?');

  const insertConsult = db.prepare(`
    INSERT OR IGNORE INTO consultations (
      consult_code, patient_id, selected_facts_json,
      primary_disease_code, primary_disease_name, urgency,
      cf_interview, cf_uniform, result_json, review_status, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Tinjauan', ?)
  `);

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 14) continue;

    const createdAt = parseIndonesianTimestamp(cols[0]);
    const fullName = cols[1].trim();
    const age = Number.parseInt(cols[2], 10) || 20;
    const rawGender = cols[3].toLowerCase();
    const gender = rawGender.includes('laki') ? 'Laki-laki' : 'Perempuan';
    const mrNumber = `RM-KUES-${String(i).padStart(3, '0')}`;
    const consultCode = `KNS-KUES-${String(i).padStart(3, '0')}`;
    const username = slugUsername(fullName, i);

    insertPatient.run(
      mrNumber,
      username,
      fullName,
      age,
      gender,
      '-',
      'Data Kuesioner Observasi',
      cols[11]?.trim().toLowerCase() === 'ya' ? 'Riwayat cacingan/penyakit usus' : '',
      createdAt,
    );

    const pRow = getPatientByMr.get(mrNumber) as { id: number } | undefined;
    if (!pRow) continue;

    const selectedFacts = mapRowToFacts(cols);
    const result = evaluateInference(selectedFacts, facts, diseases, rules);

    insertConsult.run(
      consultCode,
      pRow.id,
      JSON.stringify(selectedFacts),
      result.primary.disease_code,
      result.primary.disease_name,
      result.primary.urgency,
      result.primary.cf_interview,
      result.primary.cf_uniform,
      JSON.stringify(result),
      createdAt,
    );
  }
}
