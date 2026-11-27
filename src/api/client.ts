import type {
  AuthAccount,
  ConsultationRecord,
  DashboardStats,
  DiseaseItem,
  FactItem,
  InferenceResult,
  PaperScenario,
  PatientRecord,
  RuleItem,
  StaffRole,
  StaffUser,
} from '../types/clinical';

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Permintaan gagal (${res.status}).`);
  }
  return data as T;
}

export const api = {
  getKnowledgeBase: () =>
    requestJson<{
      facts: FactItem[];
      diseases: DiseaseItem[];
      rules: RuleItem[];
      scenarios: Record<string, PaperScenario>;
    }>('/api/knowledge-base'),

  registerPatient: (payload: {
    username: string;
    password: string;
    full_name: string;
    age: number;
    gender: 'Laki-laki' | 'Perempuan';
    phone: string;
    address: string;
    medical_history: string;
    mr_number?: string;
  }) =>
    requestJson<{ patient: PatientRecord; token: string; user: AuthAccount }>(
      '/api/patients/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  submitConsultation: (
    token: string,
    selected_facts: Record<string, number>,
    patient_id?: number,
  ) =>
    requestJson<{
      consultation: ConsultationRecord;
      result: InferenceResult;
      patient: PatientRecord;
    }>(
      '/api/consultations',
      {
        method: 'POST',
        body: JSON.stringify({ patient_id, selected_facts }),
      },
      token,
    ),

  getMyConsultations: (token: string) =>
    requestJson<{ consultations: ConsultationRecord[] }>('/api/patient/consultations', {}, token),

  lookupConsultations: (q: string) =>
    requestJson<{ consultations: ConsultationRecord[] }>(
      `/api/consultations/lookup?q=${encodeURIComponent(q)}`,
    ),

  getAuthStatus: () =>
    requestJson<{ needsSetup: boolean; envAdminConfigured: boolean }>('/api/auth/status'),

  setupInitialStaff: (payload: {
    adminUsername: string;
    adminName: string;
    adminPassword: string;
    doctorUsername?: string;
    doctorName?: string;
    doctorPassword?: string;
  }) =>
    requestJson<{ ok: boolean }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (username: string, password: string) =>
    requestJson<{ token: string; user: AuthAccount; patient?: PatientRecord }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: (token: string) =>
    requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token),

  getDashboardStats: (token: string) =>
    requestJson<DashboardStats>('/api/dashboard/stats', {}, token),

  getDoctorConsultations: (token: string, urgency = 'Semua') =>
    requestJson<{ consultations: ConsultationRecord[] }>(
      `/api/doctor/consultations?urgency=${encodeURIComponent(urgency)}`,
      {},
      token,
    ),

  reviewConsultation: (
    token: string,
    id: number,
    review_status: string,
    doctor_notes: string,
  ) =>
    requestJson<{ ok: boolean }>(
      `/api/doctor/consultations/${id}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify({ review_status, doctor_notes }),
      },
      token,
    ),

  createFact: (token: string, payload: FactItem) =>
    requestJson<{ ok: boolean }>(
      '/api/doctor/facts',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  updateFact: (token: string, code: string, payload: Omit<FactItem, 'code'>) =>
    requestJson<{ ok: boolean }>(
      `/api/doctor/facts/${encodeURIComponent(code)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token,
    ),

  updateFactExpertCf: (token: string, code: string, cf_expert: number | null) =>
    requestJson<{ ok: boolean }>(
      `/api/doctor/facts/${encodeURIComponent(code)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ cf_expert }),
      },
      token,
    ),

  deleteFact: (token: string, code: string) =>
    requestJson<{ ok: boolean }>(
      `/api/doctor/facts/${encodeURIComponent(code)}`,
      { method: 'DELETE' },
      token,
    ),

  upsertRule: (token: string, payload: RuleItem) =>
    requestJson<{ ok: boolean }>(
      '/api/doctor/rules',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  deleteRule: (token: string, code: string) =>
    requestJson<{ ok: boolean }>(
      `/api/doctor/rules/${encodeURIComponent(code)}`,
      { method: 'DELETE' },
      token,
    ),

  getAdminUsers: (token: string) =>
    requestJson<{ users: StaffUser[] }>('/api/admin/users', {}, token),

  createAdminUser: (
    token: string,
    payload: {
      username: string;
      full_name: string;
      role: StaffRole;
      specialty: string;
      password: string;
    },
  ) =>
    requestJson<{ ok: boolean }>(
      '/api/admin/users',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  setUserActive: (token: string, id: number, is_active: boolean) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/users/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ is_active }),
      },
      token,
    ),

  getPatientsList: (token: string, q = '') =>
    requestJson<{ patients: PatientRecord[] }>(
      `/api/admin/patients?q=${encodeURIComponent(q)}`,
      {},
      token,
    ),

  updateDiseaseMetadata: (
    token: string,
    code: string,
    payload: { recommendation: string; urgency: string; urgency_rank: number },
  ) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/diseases/${encodeURIComponent(code)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token,
    ),
};
