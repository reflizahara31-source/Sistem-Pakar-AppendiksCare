import { ArrowRight, BookOpen, ShieldAlert, Stethoscope } from 'lucide-react';
import type { DiseaseItem, FactItem, RuleItem } from '../types/clinical';

interface EducationViewProps {
  facts: FactItem[];
  diseases: DiseaseItem[];
  rules: RuleItem[];
  isPatientLoggedIn: boolean;
  onStartRegistration: () => void;
  onStartConsultation: () => void;
}

export function EducationView({
  facts,
  diseases,
  rules,
  isPatientLoggedIn,
  onStartRegistration,
  onStartConsultation,
}: EducationViewProps) {
  const etiologyFacts = facts.filter((f) => f.fact_type === 'etiology');

  return (
    <div className="space-y-10">
      {/* Hero Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="text-xs font-medium text-slate-500 flex flex-wrap items-center gap-2">
                <span>Penapisan Awal Klinis</span>
                <span aria-hidden="true">·</span>
                <span>Forward Chaining &amp; Certainty Factor</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
                Kenali Gejala Apendisitis Lebih Dini Sebelum Terjadi Komplikasi
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                <strong>Apendisitis</strong> (radang usus buntu) adalah peradangan pada{' '}
                <em>apendiks vermiformis</em> yang menjadi salah satu penyebab nyeri perut akut paling
                sering membutuhkan tindakan bedah. Pada fase awal, nyeri kerap dirasakan tumpul di ulu
                hati sehingga sering dikira sakit maag dan terlambat ditangani.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isPatientLoggedIn ? (
                <button
                  type="button"
                  onClick={onStartConsultation}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer"
                >
                  Mulai Konsultasi Mandiri
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStartRegistration}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer"
                >
                  Daftar &amp; Mulai Konsultasi
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Clinical Anatomical Vector Diagram: Visceral to Somatic Pain Migration */}
          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <span className="text-sm font-semibold text-slate-900">
                Pola Khas Pergeseran Nyeri Apendisitis
              </span>
              <span className="text-xs font-mono text-slate-500">G001 → G002 → G003</span>
            </div>

            <div className="flex items-center justify-center py-2">
              <svg
                viewBox="0 0 320 230"
                className="w-full max-w-[300px] h-auto"
                role="img"
                aria-label="Diagram pergeseran nyeri dari ulu hati ke titik McBurney di perut kanan bawah"
              >
                <path
                  d="M75,20 C75,20 95,12 160,12 C225,12 245,20 245,20 L255,140 C255,180 225,212 160,212 C95,212 65,180 65,140 Z"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                  strokeWidth="2"
                />
                <line x1="160" y1="25" x2="160" y2="205" stroke="#E2E8F0" strokeDasharray="4 4" />
                <line x1="72" y1="115" x2="248" y2="115" stroke="#E2E8F0" strokeDasharray="4 4" />
                <circle cx="160" cy="115" r="4" fill="#94A3B8" />
                <circle cx="160" cy="88" r="22" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
                <text x="160" y="92" textAnchor="middle" fontSize="11" fontWeight="600" fill="#92400E">
                  G001
                </text>
                <path
                  d="M148,104 Q126,126 116,144"
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <polygon points="112,148 122,144 115,137" fill="#0F766E" />
                <circle cx="108" cy="158" r="18" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" />
                <text x="108" y="162" textAnchor="middle" fontSize="11" fontWeight="700" fill="#991B1B">
                  G003
                </text>
                <text x="195" y="75" fontSize="10" fill="#475569" fontWeight="500">
                  1. Nyeri Viseral Awal
                </text>
                <text x="195" y="88" fontSize="9.5" fill="#64748B">
                  Ulu hati / sekitar pusar
                </text>
                <text x="145" y="160" fontSize="10" fill="#991B1B" fontWeight="600">
                  2. Titik McBurney (Kanan Bawah)
                </text>
                <text x="145" y="173" fontSize="9.5" fill="#64748B">
                  Nyeri somatik tajam &amp; menetap
                </text>
              </svg>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-200 pt-3 mt-2">
              Catatan anatomis: Sisi kanan tubuh pasien berada di sebelah kiri pada tampilan pemeriksaan
              klinis. Pergeseran nyeri ke kuadran kanan bawah merupakan penanda spesifik (<span className="font-mono">CF pakar 0,8–0,9</span>).
            </p>
          </div>
        </div>
      </section>

      {/* Pathophysiology & Warning Signs */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-slate-900">
            <BookOpen className="w-5 h-5 text-[#0F766E]" />
            <h2 className="text-lg font-semibold">Penyebab &amp; Patofisiologi</h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Peradangan diawali sumbatan lumen apendiks yang memicu peningkatan tekanan di dalam saluran,
            gangguan aliran darah dinding apendiks, hingga infeksi bakteri.
          </p>
          <ul className="space-y-2.5 pt-2 border-t border-slate-100">
            {etiologyFacts.map((f) => (
              <li key={f.code} className="text-sm">
                <span className="font-mono text-xs font-semibold text-[#0F766E] mr-2">{f.code}</span>
                <span className="font-medium text-slate-800">{f.name}</span>
                <p className="text-xs text-slate-500 mt-0.5">{f.description}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-slate-900">
            <Stethoscope className="w-5 h-5 text-[#0F766E]" />
            <h2 className="text-lg font-semibold">Tanda Pemeriksaan Fisik</h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Dalam pemeriksaan klinis oleh dokter, terdapat beberapa tanda khas untuk membedakan apendisitis
            dengan gangguan pencernaan biasa:
          </p>
          <ul className="space-y-2.5 pt-2 border-t border-slate-100 text-sm text-slate-700">
            <li>
              <strong className="text-slate-900">Nyeri Tekan &amp; Lepas McBurney (G004):</strong> Nyeri
              tajam di perut kanan bawah saat ditekan atau dilepas mendadak.
            </li>
            <li>
              <strong className="text-slate-900">Tanda Rovsing (G009):</strong> Perut kanan bawah terasa
              nyeri saat perut sisi kiri bawah ditekan.
            </li>
            <li>
              <strong className="text-slate-900">Tanda Psoas &amp; Obturator (G009):</strong> Nyeri kanan
              bawah saat pinggul diekstensi atau diputar ke dalam.
            </li>
            <li>
              <strong className="text-slate-900">Perut Kaku Seperti Papan (G010):</strong> Defans muskular
              akibat iritasi peritoneum menyeluruh.
            </li>
          </ul>
        </div>

        <div className="bg-red-50/70 border border-red-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-red-900">
            <ShieldAlert className="w-5 h-5 text-red-600" />
            <h2 className="text-lg font-semibold">Kapan Harus Segera ke IGD?</h2>
          </div>
          <p className="text-sm text-red-900/90 leading-relaxed">
            Apendisitis yang terlambat ditangani dapat pecah (<strong>perforasi</strong>) dan memicu
            infeksi rongga perut berbahaya. Segera ke IGD apabila mengalami:
          </p>
          <ul className="space-y-2 pt-2 border-t border-red-200 text-sm text-red-900">
            <li>1. Nyeri hebat dan menetap di perut kanan bawah (titik McBurney).</li>
            <li>2. Perut terasa keras, tegang, atau kaku seperti papan saat disentuh.</li>
            <li>3. Demam tinggi di atas 38,5 °C disertai denyut nadi cepat atau menggigil.</li>
            <li>4. Muntah berulang hingga tidak dapat menahan cairan.</li>
          </ul>
          <p className="text-xs text-red-800 pt-2">
            Sistem ini hanya berfungsi sebagai penapisan awal dan <strong>tidak menggantikan pemeriksaan dokter</strong>.
          </p>
        </div>
      </section>

      {/* Classification Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Klasifikasi Kesimpulan, Tingkat Urgensi &amp; Diagnosis Banding
            </h2>
            <p className="text-sm text-slate-500">
              Model membedakan tiga jenis apendisitis serta dua diagnosis banding non-bedah yang sering menyerupai usus buntu.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">Tabel Keputusan P01–P06</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <th className="py-2.5 pr-4">Kode</th>
                <th className="py-2.5 pr-4">Kesimpulan Klinis</th>
                <th className="py-2.5 pr-4">Tingkat Urgensi</th>
                <th className="py-2.5">Rekomendasi Tindakan Pertama</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {diseases.map((d) => (
                <tr key={d.code} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900">{d.code}</td>
                  <td className="py-3 pr-4 font-medium text-slate-900">{d.name}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`text-xs font-semibold ${
                        d.urgency === 'Darurat CITO'
                          ? 'text-red-700'
                          : d.urgency === 'Darurat sedang'
                            ? 'text-amber-700'
                            : d.urgency === 'Normal'
                              ? 'text-emerald-700'
                              : 'text-sky-700'
                      }`}
                    >
                      {d.urgency}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600">{d.recommendation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Methodology & Rules Overview */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Cara Kerja Forward Chaining &amp; Certainty Factor
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Penalaran bergerak dari fakta gejala yang dipilih pasien menuju kesimpulan melalui evaluasi
              aturan <span className="font-mono text-xs">IF-THEN</span>. Tingkat kepastian setiap premis
              dihitung dengan mengalikan bobot pakar dan keyakinan pengguna:
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 font-mono text-xs text-slate-800 space-y-1.5">
              <div>CF_E = CF_pakar × CF_user</div>
              <div>CF_comb = CF_1 + CF_2 × (1 − CF_1)</div>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Karena kombinasi sekuensial cepat mendekati 1, tingkat kegawatan (<em>urgensi</em>)
              ditentukan oleh aturan penyakit—bukan semata dari besarnya angka CF. Apabila lebih dari
              satu aturan terpenuhi, sistem memprioritaskan urgensi klinis tertinggi terlebih dahulu.
            </p>
          </div>

          <div className="lg:col-span-7">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Basis Aturan Inferensi Aktif
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3">Aturan</th>
                    <th className="py-2 px-3">Premis (IF)</th>
                    <th className="py-2 px-3">Kesimpulan (THEN)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map((r) => (
                    <tr key={r.code}>
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{r.code}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{r.description}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {r.disease_code} — {diseases.find((d) => d.code === r.disease_code)?.name}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
