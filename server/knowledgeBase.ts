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

export const INITIAL_FACTS: FactItem[] = [
  {
    code: 'G001',
    name: 'Nyeri di ulu hati atau sekitar pusar',
    category: 'Gejala subjektif/awal',
    fact_type: 'symptom',
    cf_expert: 0.4,
    description:
      'Nyeri tumpul viseral akibat distensi awal lumen apendiks, sering disalahartikan sebagai nyeri lambung/maag.',
    group_label: 'Keluhan Nyeri & Lokasi',
  },
  {
    code: 'G002',
    name: 'Pergeseran lokasi nyeri ke perut kanan bawah',
    category: 'Gejala spesifik',
    fact_type: 'symptom',
    cf_expert: 0.8,
    description:
      'Perpindahan nyeri dari ulu hati/pusar menuju fosa iliaka kanan saat peradangan mengenai peritoneum parietal.',
    group_label: 'Keluhan Nyeri & Lokasi',
  },
  {
    code: 'G003',
    name: 'Nyeri menetap/hebat di titik McBurney',
    category: 'Gejala kunci',
    fact_type: 'symptom',
    cf_expert: 0.9,
    description:
      'Nyeri tajam dan menetap pada sepertiga lateral garis antara pusar dan tulang panggul kanan (titik McBurney).',
    group_label: 'Keluhan Nyeri & Lokasi',
  },
  {
    code: 'G004',
    name: 'Nyeri tekan atau nyeri lepas di kanan bawah',
    category: 'Pemeriksaan fisik',
    fact_type: 'symptom',
    cf_expert: 0.9,
    description:
      'Nyeri meningkat saat perut kanan bawah ditekan atau ketika tekanan dilepaskan tiba-tiba (tanda Blumberg).',
    group_label: 'Pemeriksaan Fisik & Tanda Darurat',
  },
  {
    code: 'G005',
    name: 'Mual dan/atau muntah',
    category: 'Gejala penyerta',
    fact_type: 'symptom',
    cf_expert: 0.4,
    description:
      'Respons refleks saluran cerna yang umumnya menyertai setelah rasa nyeri di perut mulai dirasakan.',
    group_label: 'Gejala Penyerta & Demam',
  },
  {
    code: 'G006',
    name: 'Kehilangan nafsu makan (anoreksia)',
    category: 'Gejala penyerta',
    fact_type: 'symptom',
    cf_expert: 0.3,
    description:
      'Penurunan nafsu makan secara tiba-tiba yang kerap muncul bersama nyeri perut awal.',
    group_label: 'Gejala Penyerta & Demam',
  },
  {
    code: 'G007',
    name: 'Demam ringan (37,5–38 °C)',
    category: 'Gejala sistemik',
    fact_type: 'symptom',
    cf_expert: 0.5,
    description:
      'Peningkatan suhu tubuh ringan (subfebris) akibat respons peradangan akut pada apendiks.',
    group_label: 'Gejala Penyerta & Demam',
  },
  {
    code: 'G008',
    name: 'Demam tinggi (> 38,5 °C)',
    category: 'Gejala komplikasi',
    fact_type: 'symptom',
    cf_expert: 0.7,
    description:
      'Demam tinggi disertai tanda sistemik yang mengarah pada risiko komplikasi perforasi atau sepsis.',
    group_label: 'Gejala Penyerta & Demam',
  },
  {
    code: 'G009',
    name: 'Tanda Rovsing/Psoas/Obturator positif',
    category: 'Pemeriksaan fisik',
    fact_type: 'symptom',
    cf_expert: 0.8,
    description:
      'Nyeri kanan bawah ketika perut kiri bawah ditekan (Rovsing), paha kanan diekstensikan (Psoas), atau rotasi panggul (Obturator).',
    group_label: 'Pemeriksaan Fisik & Tanda Darurat',
  },
  {
    code: 'G010',
    name: 'Perut keras kaku seperti papan (defans muskular)',
    category: 'Tanda darurat',
    fact_type: 'symptom',
    cf_expert: 0.9,
    description:
      'Otot dinding perut menegang keras tidak terkendali saat disentuh; penanda iritasi peritoneum menyeluruh akibat perforasi.',
    group_label: 'Pemeriksaan Fisik & Tanda Darurat',
  },
  {
    code: 'G011',
    name: 'Riwayat nyeri perut kanan bawah berulang (> 2 minggu)',
    category: 'Gejala kronis',
    fact_type: 'symptom',
    cf_expert: 0.6,
    description:
      'Keluhan nyeri perut kanan bawah yang hilang-timbul dan berlangsung lebih dari dua minggu.',
    group_label: 'Keluhan Nyeri & Lokasi',
  },
  {
    code: 'F001',
    name: 'Jarang makan serat/tertelan biji-bijian',
    category: 'Faktor etiologi',
    fact_type: 'etiology',
    cf_expert: null,
    description:
      'Kurang konsumsi serat meningkatkan risiko pembentukan fekalit (tinja mengeras) yang menyumbat lumen apendiks.',
    group_label: 'Faktor Penyebab & Diagnosis Banding',
  },
  {
    code: 'F002',
    name: 'Riwayat infeksi pencernaan/flu berat',
    category: 'Faktor etiologi',
    fact_type: 'etiology',
    cf_expert: null,
    description:
      'Infeksi saluran cerna atau virus dapat memicu pembengkakan jaringan limfoid (hiperplasia) di dinding apendiks.',
    group_label: 'Faktor Penyebab & Diagnosis Banding',
  },
  {
    code: 'F003',
    name: 'Riwayat cacingan/penyakit usus lain',
    category: 'Faktor etiologi',
    fact_type: 'etiology',
    cf_expert: null,
    description:
      'Infestasi parasit atau gangguan lumen usus berpotensi menyumbat pangkal apendiks.',
    group_label: 'Faktor Penyebab & Diagnosis Banding',
  },
  {
    code: 'X001',
    name: 'Nyeri mereda total setelah minum antasida',
    category: 'Diagnosis banding',
    fact_type: 'differential',
    cf_expert: null,
    description:
      'Penanda klinis gangguan asam lambung (gastritis/maag) yang membantu membedakannya dari apendisitis.',
    group_label: 'Faktor Penyebab & Diagnosis Banding',
  },
  {
    code: 'X002',
    name: 'Nyeri berhubungan erat dengan siklus haid',
    category: 'Diagnosis banding',
    fact_type: 'differential',
    cf_expert: null,
    description:
      'Penanda kelainan ginekologi (kista, dismenore, PID, atau kehamilan ektopik) serta infeksi saluran kemih.',
    group_label: 'Faktor Penyebab & Diagnosis Banding',
  },
];

export const INITIAL_DISEASES: DiseaseItem[] = [
  {
    code: 'P01',
    name: 'Apendisitis akut',
    urgency: 'Darurat sedang',
    urgency_rank: 2,
    recommendation: 'Rujuk segera ke faskes/RS untuk evaluasi apendektomi',
    clinical_note:
      'Peradangan akut apendiks dengan migrasi nyeri dari ulu hati/pusar ke titik McBurney dan nyeri tekan/lepas kanan bawah.',
  },
  {
    code: 'P02',
    name: 'Apendisitis perforasi',
    urgency: 'Darurat CITO',
    urgency_rank: 1,
    recommendation: 'Rujuk segera ke IGD RS untuk laparotomi/apendektomi dan antibiotik IV',
    clinical_note:
      'Kegawatdaruratan bedah akibat pecahnya apendiks disertai demam tinggi (> 38,5 °C) dan perut kaku seperti papan.',
  },
  {
    code: 'P03',
    name: 'Apendisitis kronis',
    urgency: 'Rutin/terjadwal',
    urgency_rank: 3,
    recommendation: 'Rujuk ke spesialis bedah untuk USG/CT-scan dan operasi elektif',
    clinical_note:
      'Nyeri perut kanan bawah yang berlangsung berulang lebih dari 2 minggu tanpa tanda kegawatan perforasi.',
  },
  {
    code: 'P04',
    name: 'Suspek gastritis/maag',
    urgency: 'Rutin/ringan',
    urgency_rank: 4,
    recommendation: 'Observasi 1×24 jam, terapi antasida/PPI, evaluasi ulang bila nyeri berpindah',
    clinical_note:
      'Nyeri ulu hati yang mereda setelah konsumsi antasida tanpa pergeseran atau nyeri menetap di kanan bawah.',
  },
  {
    code: 'P05',
    name: 'Suspek kelainan ginekologi/ISK',
    urgency: 'Rutin/evaluasi',
    urgency_rank: 5,
    recommendation: 'Konsultasi ke spesialis kebidanan atau urologi',
    clinical_note:
      'Keluhan nyeri perut bawah yang erat kaitannya dengan siklus haid atau indikasi infeksi saluran kemih.',
  },
  {
    code: 'P06',
    name: 'Non-apendisitis/normal',
    urgency: 'Normal',
    urgency_rank: 6,
    recommendation: 'Jaga pola makan bergizi dan konsumsi serat secara rutin',
    clinical_note:
      'Tidak ada aturan diagnosis apendisitis maupun diagnosis banding utama yang terpenuhi dari gejala saat ini.',
  },
];

export const INITIAL_RULES: RuleItem[] = [
  {
    code: 'R01',
    disease_code: 'P01',
    positive_premises: ['G001', 'G002', 'G003', 'G004'],
    negative_premises: [],
    description: 'G001 AND G002 AND G003 AND G004',
    eval_order: 1,
  },
  {
    code: 'R02',
    disease_code: 'P02',
    positive_premises: ['G003', 'G004', 'G008', 'G010'],
    negative_premises: [],
    description: 'G003 AND G004 AND G008 AND G010',
    eval_order: 2,
  },
  {
    code: 'R03',
    disease_code: 'P03',
    positive_premises: ['G003', 'G011'],
    negative_premises: [],
    description: 'G003 AND G011',
    eval_order: 3,
  },
  {
    code: 'R04',
    disease_code: 'P04',
    positive_premises: ['G001', 'X001'],
    negative_premises: ['G002', 'G003'],
    description: 'G001 AND X001 AND NOT G002 AND NOT G003',
    eval_order: 4,
  },
  {
    code: 'R05',
    disease_code: 'P05',
    positive_premises: ['X002'],
    negative_premises: [],
    description: 'X002',
    eval_order: 5,
  },
];

export const PAPER_SCENARIOS: Record<string, { label: string; summary: string; facts: Record<string, number> }> = {
  A: {
    label: 'Kasus A — Simulasi Jurnal',
    summary: 'G001 (0.8), G002 (0.9), G003 (1.0), G004 (0.9) + F001 (0.7) → P01 (99,64%)',
    facts: { G001: 0.8, G002: 0.9, G003: 1.0, G004: 0.9, F001: 0.7 },
  },
  B: {
    label: 'Skenario B — Perforasi',
    summary: 'G003, G004, G008, G010 (CF user 1.0) → P02 Darurat CITO (99,97%)',
    facts: { G003: 1.0, G004: 1.0, G008: 1.0, G010: 1.0 },
  },
  C: {
    label: 'Skenario C — Kronis',
    summary: 'G003, G011 (CF user 1.0) → P03 Apendisitis Kronis (96,00%)',
    facts: { G003: 1.0, G011: 1.0 },
  },
  D: {
    label: 'Skenario D — Uji Konflik',
    summary: 'R01 & R02 aktif bersamaan → Prioritas Urgensi Tertinggi (P02 CITO)',
    facts: { G001: 1.0, G002: 1.0, G003: 1.0, G004: 1.0, G008: 1.0, G010: 1.0 },
  },
};
