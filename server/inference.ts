import type { DiseaseItem, FactItem, RuleItem } from './knowledgeBase.ts';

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

export interface EtiologyDetected {
  code: string;
  name: string;
  cf_user: number;
  description: string;
}

export interface InferenceResult {
  primary: MatchedRuleOutcome;
  matched_rules: MatchedRuleOutcome[];
  sequential_first: MatchedRuleOutcome;
  has_conflict: boolean;
  etiology_detected: EtiologyDetected[];
  active_red_flags: string[];
  active_fact_count: number;
}

function round7(n: number): number {
  return Math.round(n * 1e7) / 1e7;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function evaluateInference(
  userInputs: Record<string, number>,
  facts: FactItem[],
  diseases: DiseaseItem[],
  rules: RuleItem[],
  uniformWeight = 0.85,
): InferenceResult {
  const factMap = new Map<string, FactItem>(facts.map((f) => [f.code, f]));
  const diseaseMap = new Map<string, DiseaseItem>(diseases.map((d) => [d.code, d]));

  const activeCodes = new Set<string>(
    Object.entries(userInputs)
      .filter(([, val]) => typeof val === 'number' && val > 0)
      .map(([code]) => code),
  );

  const matchedRules: MatchedRuleOutcome[] = [];

  const sortedRules = [...rules].sort((a, b) => a.eval_order - b.eval_order);
  for (const rule of sortedRules) {
    const posOk = rule.positive_premises.every((c) => activeCodes.has(c));
    const negOk = rule.negative_premises.every((c) => !activeCodes.has(c));

    if (posOk && negOk) {
      const steps: CfStepTrace[] = [];
      const uniformSteps: UniformStepTrace[] = [];
      let cfPrevInt = 0;
      let cfPrevUni = 0;

      rule.positive_premises.forEach((code, idx) => {
        const fact = factMap.get(code);
        const cfUser = Number(userInputs[code] ?? 0);
        const cfExpert = fact?.cf_expert ?? null;
        const effectiveExpert = cfExpert !== null ? cfExpert : 1.0;

        const cfeInt = round7(effectiveExpert * cfUser);
        const cfeUni = round7(uniformWeight * cfUser);

        if (idx === 0) {
          cfPrevInt = cfeInt;
          cfPrevUni = cfeUni;
        } else {
          cfPrevInt = round7(cfPrevInt + cfeInt * (1 - cfPrevInt));
          cfPrevUni = round7(cfPrevUni + cfeUni * (1 - cfPrevUni));
        }

        steps.push({
          step: idx + 1,
          code,
          fact_name: fact?.name ?? code,
          cf_user: cfUser,
          cf_expert: cfExpert,
          cf_individual: cfeInt,
          cf_cumulative: cfPrevInt,
        });

        uniformSteps.push({
          step: idx + 1,
          code,
          cf_expert_uniform: uniformWeight,
          cf_individual: cfeUni,
          cf_cumulative: cfPrevUni,
        });
      });

      const disease = diseaseMap.get(rule.disease_code);
      matchedRules.push({
        rule_code: rule.code,
        rule_description: rule.description,
        eval_order: rule.eval_order,
        disease_code: rule.disease_code,
        disease_name: disease?.name ?? rule.disease_code,
        urgency: disease?.urgency ?? 'Normal',
        urgency_rank: disease?.urgency_rank ?? 6,
        recommendation: disease?.recommendation ?? '',
        clinical_note: disease?.clinical_note ?? '',
        cf_interview: cfPrevInt,
        cf_interview_pct: round2(cfPrevInt * 100),
        cf_uniform: cfPrevUni,
        cf_uniform_pct: round2(cfPrevUni * 100),
        cf_diff: round7(Math.abs(cfPrevUni - cfPrevInt)),
        steps,
        uniform_steps: uniformSteps,
      });
    }
  }

  // Conflict resolution: prioritize highest medical urgency (lowest rank), then highest CF
  const prioritized = [...matchedRules].sort((a, b) => {
    if (a.urgency_rank !== b.urgency_rank) return a.urgency_rank - b.urgency_rank;
    return b.cf_interview - a.cf_interview;
  });

  const sequentialList = [...matchedRules].sort((a, b) => a.eval_order - b.eval_order);
  const p06 = diseaseMap.get('P06');

  const fallbackPrimary: MatchedRuleOutcome = {
    rule_code: 'DEFAULT',
    rule_description: 'Tidak ada aturan R01–R05 yang terpenuhi',
    eval_order: 99,
    disease_code: 'P06',
    disease_name: p06?.name ?? 'Non-apendisitis/normal',
    urgency: p06?.urgency ?? 'Normal',
    urgency_rank: p06?.urgency_rank ?? 6,
    recommendation: p06?.recommendation ?? '',
    clinical_note: p06?.clinical_note ?? '',
    cf_interview: 0,
    cf_interview_pct: 0,
    cf_uniform: 0,
    cf_uniform_pct: 0,
    cf_diff: 0,
    steps: [],
    uniform_steps: [],
  };

  const primary = prioritized[0] ?? fallbackPrimary;
  const sequential_first = sequentialList[0] ?? fallbackPrimary;

  const etiology_detected: EtiologyDetected[] = [];
  for (const code of [...activeCodes].sort()) {
    const f = factMap.get(code);
    if (f && f.fact_type === 'etiology') {
      etiology_detected.push({
        code,
        name: f.name,
        cf_user: Number(userInputs[code]),
        description: f.description,
      });
    }
  }

  const redFlagCodes = new Set(['G003', 'G004', 'G008', 'G009', 'G010']);
  const active_red_flags: string[] = [];
  for (const code of [...activeCodes].sort()) {
    if (redFlagCodes.has(code)) {
      const f = factMap.get(code);
      if (f) active_red_flags.push(`${f.code} — ${f.name}`);
    }
  }

  return {
    primary,
    matched_rules: prioritized,
    sequential_first,
    has_conflict: matchedRules.length > 1,
    etiology_detected,
    active_red_flags,
    active_fact_count: activeCodes.size,
  };
}
