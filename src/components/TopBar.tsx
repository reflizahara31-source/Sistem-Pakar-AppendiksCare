import { AlertOctagon, AlertTriangle, CalendarClock, CheckCircle2, Info, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AuthAccount, NavTab } from '../types/clinical';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  authUser: AuthAccount | null;
  onLogout: () => void;
}

export function TopBar({ activeTab, onSelectTab, authUser, onLogout }: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: NavTab; label: string }> =
    authUser?.role === 'patient'
      ? [
          { id: 'education', label: 'Edukasi' },
          { id: 'consult', label: 'Konsultasi Mandiri' },
          { id: 'history', label: 'Riwayat Saya' },
        ]
      : [
          { id: 'education', label: 'Edukasi' },
          { id: 'history', label: 'Cek Riwayat' },
          { id: 'register', label: 'Daftar' },
        ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('education')}
          className="text-lg font-bold tracking-tight text-slate-900 hover:text-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          ApendiksCare
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  isActive
                    ? 'text-[#0F766E] border-[#0F766E] font-semibold'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {authUser?.role === 'patient' ? (
            <button
              type="button"
              onClick={onLogout}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Keluar ({authUser.username})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('login')}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2 text-xs font-semibold text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk
            </button>
          )}
          <button
            type="button"
            aria-label="Buka menu navigasi"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden fixed right-4 top-16 w-56 bg-white border border-slate-200 rounded-xl shadow-lg p-2 space-y-1 z-40">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium cursor-pointer ${
                  isActive ? 'bg-teal-50 text-[#0F766E] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {authUser?.role === 'patient' ? (
            <button
              type="button"
              onClick={() => {
                onLogout();
                setMobileOpen(false);
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              Keluar ({authUser.username})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onSelectTab('login');
                setMobileOpen(false);
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-[#0F766E] hover:bg-teal-50 cursor-pointer"
            >
              Masuk
            </button>
          )}
        </div>
      )}
    </header>
  );
}

export function getUrgencyPresentation(urgency: string) {
  switch (urgency) {
    case 'Darurat CITO':
      return {
        label: 'Darurat CITO — Segera ke IGD',
        bg: 'bg-red-50',
        border: 'border-red-200',
        text: 'text-red-800',
        Icon: AlertOctagon,
      };
    case 'Darurat sedang':
      return {
        label: 'Darurat Sedang — Rujuk Faskes/RS',
        bg: 'bg-amber-50',
        border: 'border-amber-200',
        text: 'text-amber-900',
        Icon: AlertTriangle,
      };
    case 'Rutin/terjadwal':
      return {
        label: 'Rutin / Terjadwal — Spesialis Bedah',
        bg: 'bg-sky-50',
        border: 'border-sky-200',
        text: 'text-sky-900',
        Icon: CalendarClock,
      };
    case 'Rutin/ringan':
    case 'Rutin/evaluasi':
      return {
        label: `${urgency} — Evaluasi Klinis`,
        bg: 'bg-indigo-50',
        border: 'border-indigo-200',
        text: 'text-indigo-900',
        Icon: Info,
      };
    default:
      return {
        label: 'Normal — Non-Apendisitis',
        bg: 'bg-emerald-50',
        border: 'border-emerald-200',
        text: 'text-emerald-900',
        Icon: CheckCircle2,
      };
  }
}
