import { useEffect, useState } from 'react';
import { api } from './api/client';
import { ConsultationView } from './components/ConsultationView';
import { EducationView } from './components/EducationView';
import { LoginView } from './components/LoginView';
import { PatientHistoryView } from './components/PatientHistoryView';
import { PatientRegistrationView } from './components/PatientRegistrationView';
import { StaffDashboardView } from './components/StaffDashboardView';
import { TopBar } from './components/TopBar';
import type {
  AuthAccount,
  DiseaseItem,
  FactItem,
  NavTab,
  PaperScenario,
  PatientRecord,
  RuleItem,
} from './types/clinical';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('education');
  const [facts, setFacts] = useState<FactItem[]>([]);
  const [diseases, setDiseases] = useState<DiseaseItem[]>([]);
  const [rules, setRules] = useState<RuleItem[]>([]);
  const [scenarios, setScenarios] = useState<Record<string, PaperScenario>>({});
  const [loadingKb, setLoadingKb] = useState(true);
  const [kbError, setKbError] = useState('');

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthAccount | null>(null);
  const [activePatient, setActivePatient] = useState<PatientRecord | null>(null);

  async function loadKnowledgeBase() {
    try {
      const kb = await api.getKnowledgeBase();
      setFacts(kb.facts);
      setDiseases(kb.diseases);
      setRules(kb.rules);
      setScenarios(kb.scenarios);
      setKbError('');
    } catch (err) {
      setKbError((err as Error).message);
    } finally {
      setLoadingKb(false);
    }
  }

  useEffect(() => {
    loadKnowledgeBase();
  }, []);

  async function handleLogout() {
    if (authToken) {
      await api.logout(authToken).catch(() => {});
    }
    setAuthToken(null);
    setAuthUser(null);
    setActivePatient(null);
    setActiveTab('education');
  }

  // When logged in as Doctor or Admin, hide public topbar (Edukasi, Pendaftaran, Konsultasi Mandiri)
  // and switch completely to the left sidebar menu layout!
  if (authToken && authUser && (authUser.role === 'doctor' || authUser.role === 'admin')) {
    return (
      <StaffDashboardView
        token={authToken}
        authUser={authUser}
        facts={facts}
        diseases={diseases}
        rules={rules}
        onLogout={handleLogout}
        onKnowledgeBaseUpdated={loadKnowledgeBase}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        authUser={authUser}
        onLogout={handleLogout}
      />

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-8">
        {loadingKb ? (
          <div className="py-20 text-center text-sm text-slate-500">
            Memuat basis pengetahuan klinis...
          </div>
        ) : kbError ? (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-800">
            Gagal memuat basis pengetahuan: {kbError}
          </div>
        ) : (
          <>
            {activeTab === 'education' && (
              <EducationView
                facts={facts}
                diseases={diseases}
                rules={rules}
                isPatientLoggedIn={authUser?.role === 'patient'}
                onStartRegistration={() => setActiveTab('register')}
                onStartConsultation={() => setActiveTab('consult')}
              />
            )}

            {activeTab === 'register' && (
              <PatientRegistrationView
                onRegisteredAndSignedIn={(token, user, patient) => {
                  setAuthToken(token);
                  setAuthUser(user);
                  setActivePatient(patient);
                  setActiveTab('consult');
                }}
                onGoToLogin={() => setActiveTab('login')}
              />
            )}

            {activeTab === 'consult' &&
              (authToken && authUser ? (
                <ConsultationView
                  token={authToken}
                  authUser={authUser}
                  facts={facts}
                  scenarios={scenarios}
                  activePatient={activePatient}
                />
              ) : (
                <LoginView
                  onAuthenticated={(token, user, patient) => {
                    setAuthToken(token);
                    setAuthUser(user);
                    if (patient) setActivePatient(patient);
                    if (user.role === 'patient') {
                      setActiveTab('consult');
                    }
                  }}
                  onGoRegister={() => setActiveTab('register')}
                />
              ))}

            {activeTab === 'history' && (
              <PatientHistoryView token={authToken} authUser={authUser} />
            )}

            {activeTab === 'login' && (
              <LoginView
                onAuthenticated={(token, user, patient) => {
                  setAuthToken(token);
                  setAuthUser(user);
                  if (patient) setActivePatient(patient);
                  if (user.role === 'patient') {
                    setActiveTab('consult');
                  }
                }}
                onGoRegister={() => setActiveTab('register')}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 px-4 sm:px-6 no-print">
        <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-500">
          <div>
            ApendiksCare · Sistem Pakar Penapisan Awal Penyakit Apendisitis (Metode Forward Chaining &amp; Certainty Factor)
          </div>
          <div>
            Alat bantu penapisan awal — tidak menggantikan pemeriksaan klinis dokter.
          </div>
        </div>
      </footer>
    </div>
  );
}
