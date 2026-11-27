export type NavTab = 'education' | 'consult' | 'history' | 'register' | 'login';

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
  is_active?: number;
  created_at?: string;
}

export interface FactItem {
  code: string;
  name: string;
  category: string;
  fact_type: 'symptom' | 'etiology' | 'differential';
  cf_expert: number | null;
  description: string;
  group_label: string;
}

export interface DiseaseItem {
  code: string;
  name: string;
  urgency: string;
  urgency_rank: number;
  recommendation: string;
  clinical_note: string;
}

export interface RuleItem {
  code: string;
  disease_code: string;
  positive_premises: string[];
  negative_premises: string[];
  description: string;
  eval_order: number;
}

export interface PaperScenario {
  label: string;
  summary: string;
  facts: Record<string, number>;
}

export interface PatientRecord {
  id: number;
  mr_number: string;
  username: string;
  full_name: string;
  age: number;
  gender: 'Laki-laki' | 'Perempuan';
  phone: string;
  address: string;
  medical_history: string;
  created_at: string;
}

export interface CfStepTrace {
  step: number;
  code: string;
  fact_name: string;
  cf_user: number;
  cf_expert: number | null;
  cf_individual: number;
  cf_cumulative: number;
}

export interface UniformStepTrace {
  step: number;
  code: string;
  cf_expert_uniform: number;
  cf_individual: number;
  cf_cumulative: number;
}

export interface MatchedRuleOutcome {
  rule_code: string;
  rule_description: string;
  eval_order: number;
  disease_code: string;
  disease_name: string;
  urgency: string;
  urgency_rank: number;
  recommendation: string;
  clinical_note: string;
  cf_interview: number;
  cf_interview_pct: number;
  cf_uniform: number;
  cf_uniform_pct: number;
  cf_diff: number;
  steps: CfStepTrace[];
  uniform_steps: UniformStepTrace[];
}

export interface InferenceResult {
  primary: MatchedRuleOutcome;
  matched_rules: MatchedRuleOutcome[];
  sequential_first: MatchedRuleOutcome;
  has_conflict: boolean;
  etiology_detected: Array<{
    code: string;
    name: string;
    cf_user: number;
    description: string;
  }>;
  active_red_flags: string[];
  active_fact_count: number;
}

export interface ConsultationRecord {
  id: number;
  consult_code: string;
  patient_id: number;
  mr_number: string;
  patient_name: string;
  age: number;
  gender: string;
  phone: string;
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

export interface DashboardStats {
  totalPatients: number;
  totalConsultations: number;
  emergencyCount: number;
  pendingReviewCount: number;
  byDisease: Array<{ name: string; code: string; count: number }>;
  byUrgency: Array<{ urgency: string; count: number }>;
}
