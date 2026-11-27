import { AlertTriangle, Check, Printer, RotateCcw, Sparkles, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type {
  AuthAccount,
  ConsultationRecord,
  FactItem,
  InferenceResult,
  PaperScenario,
  PatientRecord,
} from '../types/clinical';
import { CfChart } from './CfChart';
import { getUrgencyPresentation } from './TopBar';

interface ConsultationViewProps {
  token: string;
  authUser: AuthAccount;
  facts: FactItem[];
  scenarios: Record<string, PaperScenario>;
  activePatient: PatientRecord | null;
}

const DEFAULT_GROUPS = [
  'Keluhan Nyeri & Lokasi',
  'Gejala Penyerta & Demam',
  'Pemeriksaan Fisik & Tanda Darurat',
  'Faktor Penyebab & Diagnosis Banding',
];

const CF_PRESETS = [
  { val: 0.2, label: '0,2 Tidak Yakin' },
  { val: 0.4, label: '0,4 Sedikit Yakin' },
  { val: 0.6, label: '0,6 Cukup Yakin' },
  { val: 0.8, label: '0,8 Yakin' },
  { val: 0.9, label: '0,9 Sangat Yakin' },
  { val: 1.0, label: '1,0 Pasti' },
];

export function ConsultationView({
  token,
  authUser,
  facts,
  scenarios,
  activePatient,
}: ConsultationViewProps) {
  const [selectedFacts, setSelectedFacts] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<{
    consultation: ConsultationRecord;
    result: InferenceResult;
    patient: PatientRecord;
  } | null>(null);

  function toggleFact(code: string) {
    setSelectedFacts((prev) => {
      const next = { ...prev };
      if (next[code] !== undefined) {
        delete next[code];
      } else {
        next[code] = 0.8;
      }
      return next;
    });
  }

  function setFactCf(code: string, val: number) {
    setSelectedFacts((prev) => ({
      ...prev,
      [code]: Math.min(1, Math.max(0.1, Math.round(val * 100) / 100)),
    }));
  }

  function applyScenario(key: string) {
    const sc = scenarios[key];
    if (!sc) return;
    setSelectedFacts({ ...sc.facts });
    setOutcome(null);
    setError('');
  }

  function resetSelection() {
    setSelectedFacts({});
    setOutcome(null);
    setError('');
  }

  async function handleSubmit() {
    setError('');
    setSubmitting(true);
    try {
      const res = await api.submitConsultation(token, selectedFacts, activePatient?.id);
      setOutcome(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const extraGroups = Array.from(new Set(facts.map((f) => f.group_label))).filter(
    (g) => !DEFAULT_GROUPS.includes(g),
  );
  const allGroups = [...DEFAULT_GROUPS, ...extraGroups];
  const activeCount = Object.keys(selectedFacts).length;

  return (
    <div className="space-y-8">
      {/* Header & Active Patient Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-5 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Konsultasi Mandiri Apendisitis</h1>
          <p className="text-sm text-slate-600 mt-1">
            Pilih gejala, faktor risiko, serta tingkat keyakinan Anda (<span className="font-mono text-xs">0,1 – 1,0</span>) untuk dianalisis oleh sistem.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex items-center gap-3 text-xs">
          <UserCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
          <div>
            <div className="font-semibold text-slate-900">{authUser.full_name}</div>
            <div className="text-slate-500 font-mono">
              {authUser.mr_number || authUser.username}
              {activePatient ? ` · ${activePatient.age} th · ${activePatient.gender}` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Scenario Quick Presets */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Sparkles className="w-4 h-4 text-[#0F766E]" />
            <span>Simulasi Cepat Kasus Uji (Untuk Pengujian Sistem)</span>
          </div>
          <button
            type="button"
            onClick={resetSelection}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer self-start"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Pilihan
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {Object.entries(scenarios).map(([key, sc]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyScenario(key)}
              className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#0F766E] hover:bg-teal-50/40 transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-slate-900">{sc.label}</div>
              <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">{sc.summary}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Symptom Groups */}
      <div className="space-y-6 no-print">
        {allGroups.map((group) => {
          const groupFacts = facts.filter((f) => f.group_label === group);
          if (groupFacts.length === 0) return null;
          return (
            <section key={group} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">{group}</h2>
                <span className="text-xs text-slate-500">{groupFacts.length} item</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {groupFacts.map((f) => {
                  const isActive = selectedFacts[f.code] !== undefined;
                  const cfVal = selectedFacts[f.code] ?? 0.8;
                  return (
                    <div
                      key={f.code}
                      className={`rounded-xl border p-4 transition-colors ${
                        isActive
                          ? 'bg-teal-50/35 border-[#0F766E]'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-xs text-slate-500 flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-800">{f.code}</span>
                            <span aria-hidden="true">·</span>
                            <span>{f.category}</span>
                            {f.cf_expert !== null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">CF Pakar {f.cf_expert.toFixed(1)}</span>
                              </>
                            )}
                          </div>
                          <h3 className="text-sm font-semibold text-slate-900">{f.name}</h3>
                          <p className="text-xs text-slate-600 leading-relaxed">{f.description}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleFact(f.code)}
                          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#0F766E] text-white border-[#0F766E]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {isActive && <Check className="w-3.5 h-3.5" />}
                          {isActive ? 'Ya, Dialami' : 'Tidak'}
                        </button>
                      </div>

                      {isActive && (
                        <div className="mt-4 pt-3 border-t border-teal-200/70 space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">
                              Tingkat Keyakinan Pengguna (CF User)
                            </span>
                            <span className="font-mono font-semibold text-[#0F766E]">
                              {cfVal.toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.1}
                            max={1.0}
                            step={0.1}
                            value={cfVal}
                            onChange={(e) => setFactCf(f.code, Number(e.target.value))}
                            className="w-full accent-[#0F766E] cursor-pointer"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {CF_PRESETS.map((p) => (
                              <button
                                key={p.val}
                                type="button"
                                onClick={() => setFactCf(f.code, p.val)}
                                className={`px-2 py-1 text-[11px] rounded border cursor-pointer transition-colors ${
                                  Math.abs(cfVal - p.val) < 0.01
                                    ? 'bg-[#0F766E] text-white border-[#0F766E]'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        {error && (
          <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="text-sm text-slate-600">
            Fakta aktif terpilih:{' '}
            <strong className="font-mono text-slate-900">{activeCount}</strong> dari{' '}
            <span className="font-mono">{facts.length}</span> gejala &amp; faktor.
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="px-6 py-3 text-sm font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Menghitung Inferensi...'
              : 'Proses Diagnosis & Simpan ke Rekam Medis'}
          </button>
        </div>
      </div>

      {/* Inference Output Section */}
      {outcome && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 print-container">
          {(() => {
            const { result, consultation, patient } = outcome;
            const { primary } = result;
            const urg = getUrgencyPresentation(primary.urgency);
            const UrgIcon = urg.Icon;

            return (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-200 pb-5">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      KODE KONSULTASI: {consultation.consult_code} · NO. RM: {patient.mr_number} ·{' '}
                      {consultation.created_at}
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 mt-1">
                      Hasil Penapisan Awal — {patient.full_name} ({patient.age} th, {patient.gender})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <Printer className="w-4 h-4" />
                    Cetak Ringkasan
                  </button>
                </div>

                {/* Primary Conclusion Banner */}
                <div className={`rounded-xl border p-5 sm:p-6 ${urg.bg} ${urg.border} ${urg.text}`}>
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold">
                        <UrgIcon className="w-4 h-4" />
                        <span>{urg.label}</span>
                      </div>
                      <h3 className="text-2xl font-bold tracking-tight">
                        {primary.disease_code} — {primary.disease_name}
                      </h3>
                      <p className="text-sm opacity-90">{primary.clinical_note}</p>
                    </div>
                    <div className="bg-white/80 border border-current/20 rounded-lg px-5 py-3 text-left lg:text-right shrink-0">
                      <div className="text-xs font-medium opacity-80">Tingkat Kepastian (CF)</div>
                      <div className="text-3xl font-bold font-mono tabular-nums">
                        {primary.cf_interview_pct.toFixed(2)}%
                      </div>
                      <div className="text-xs font-mono opacity-80">
                        CF = {primary.cf_interview.toFixed(7)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-current/20 text-sm">
                    <strong>Rekomendasi Tindakan Pertama:</strong> {primary.recommendation}
                  </div>
                </div>

                {result.has_conflict && (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-900 space-y-2">
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-amber-700" />
                      <span>Resolusi Konflik Aturan Terdeteksi ({result.matched_rules.length} Aturan Terpenuhi)</span>
                    </div>
                    <p className="text-xs leading-relaxed">
                      Beberapa aturan terpenuhi secara bersamaan. Sesuai protokol keselamatan klinis,
                      sistem memprioritaskan kesimpulan dengan <strong>tingkat urgensi medis tertinggi</strong>.
                    </p>
                    <ul className="text-xs font-mono space-y-1 pt-1">
                      {result.matched_rules.map((m) => (
                        <li key={m.rule_code}>
                          • {m.rule_code} → {m.disease_code} ({m.disease_name}) · Urgensi: {m.urgency} ·
                          CF = {m.cf_interview.toFixed(4)} ({m.cf_interview_pct.toFixed(2)}%)
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {primary.disease_code === 'P06' && result.active_red_flags.length > 0 && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-xs text-red-900 space-y-1.5">
                    <div className="font-semibold">
                      Perhatian Klinis: Gejala Kunci Terdeteksi Meskipun Pola Aturan Penuh Belum Terpenuhi
                    </div>
                    <p>
                      Anda memilih tanda bahaya berikut: {result.active_red_flags.join(', ')}. Segera
                      periksakan diri langsung ke dokter atau puskesmas terdekat.
                    </p>
                  </div>
                )}

                {result.etiology_detected.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Faktor Penyebab (Etiologi) yang Terdeteksi
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {result.etiology_detected.map((et) => (
                        <div key={et.code} className="bg-white border border-slate-200 rounded-lg p-3 text-xs">
                          <div className="font-semibold text-slate-900">
                            <span className="font-mono text-[#0F766E] mr-1.5">{et.code}</span>
                            {et.name} (CF User: <span className="font-mono">{et.cf_user.toFixed(1)}</span>)
                          </div>
                          <p className="text-slate-600 mt-1">{et.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {primary.steps.length > 0 && (
                  <div className="space-y-5">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 mb-2">
                        Rincian Perhitungan Sekuensial Certainty Factor ({primary.rule_code})
                      </h4>
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                            <tr>
                              <th className="py-2.5 px-3">Langkah</th>
                              <th className="py-2.5 px-3">Kode</th>
                              <th className="py-2.5 px-3">Fakta Aktif</th>
                              <th className="py-2.5 px-3 text-right">CF User</th>
                              <th className="py-2.5 px-3 text-right">CF Pakar</th>
                              <th className="py-2.5 px-3 text-right">CF Individu</th>
                              <th className="py-2.5 px-3 text-right">CF Kumulatif</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono">
                            {primary.steps.map((s) => (
                              <tr key={s.code}>
                                <td className="py-2.5 px-3">{s.step}</td>
                                <td className="py-2.5 px-3 font-semibold text-slate-900">{s.code}</td>
                                <td className="py-2.5 px-3 font-sans text-slate-700">{s.fact_name}</td>
                                <td className="py-2.5 px-3 text-right">{s.cf_user.toFixed(2)}</td>
                                <td className="py-2.5 px-3 text-right">
                                  {s.cf_expert !== null ? s.cf_expert.toFixed(2) : '–'}
                                </td>
                                <td className="py-2.5 px-3 text-right">{s.cf_individual.toFixed(4)}</td>
                                <td className="py-2.5 px-3 text-right font-semibold text-[#0F766E]">
                                  {s.cf_cumulative.toFixed(7)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <CfChart steps={primary.steps} uniformSteps={primary.uniform_steps} />
                  </div>
                )}
              </>
            );
          })()}
        </section>
      )}
    </div>
  );
}
