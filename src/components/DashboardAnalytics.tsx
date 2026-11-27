import type { DashboardStats } from '../types/clinical';

interface DashboardAnalyticsProps {
  stats: DashboardStats | null;
}

export function DashboardAnalytics({ stats }: DashboardAnalyticsProps) {
  if (!stats) return null;

  const maxDiseaseCount = Math.max(1, ...stats.byDisease.map((d) => d.count));
  const maxUrgencyCount = Math.max(1, ...stats.byUrgency.map((u) => u.count));

  const kpis = [
    { label: 'Total Pasien Terdaftar', value: stats.totalPatients, tone: 'text-slate-900' },
    { label: 'Total Konsultasi Selesai', value: stats.totalConsultations, tone: 'text-[#0F766E]' },
    { label: 'Kasus Darurat (CITO / Akut)', value: stats.emergencyCount, tone: 'text-red-700' },
    { label: 'Menunggu Tinjauan Dokter', value: stats.pendingReviewCount, tone: 'text-amber-700' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">{k.label}</div>
            <div className={`text-3xl font-bold font-mono tabular-nums mt-2 ${k.tone}`}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">Distribusi Kesimpulan Diagnosis</h3>
            <span className="text-xs font-mono text-slate-500">{stats.totalConsultations} kasus</span>
          </div>
          {stats.byDisease.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Belum ada data konsultasi untuk ditampilkan.
            </p>
          ) : (
            <div className="space-y-3">
              {stats.byDisease.map((item) => (
                <div key={item.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      <span className="font-mono text-slate-500 mr-1.5">{item.code}</span>
                      {item.name}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">{item.count}</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F766E] rounded-full"
                      style={{ width: `${(item.count / maxDiseaseCount) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">Proporsi Tingkat Urgensi</h3>
            <span className="text-xs font-mono text-slate-500">Prioritas Triage</span>
          </div>
          {stats.byUrgency.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Belum ada data urgensi untuk ditampilkan.
            </p>
          ) : (
            <div className="space-y-3">
              {stats.byUrgency.map((item) => {
                const barColor =
                  item.urgency === 'Darurat CITO'
                    ? 'bg-red-600'
                    : item.urgency === 'Darurat sedang'
                      ? 'bg-amber-500'
                      : item.urgency === 'Normal'
                        ? 'bg-emerald-600'
                        : 'bg-sky-600';
                return (
                  <div key={item.urgency} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{item.urgency}</span>
                      <span className="font-mono font-semibold text-slate-900">{item.count}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${(item.count / maxUrgencyCount) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
