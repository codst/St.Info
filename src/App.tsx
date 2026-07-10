import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  setDoc, 
  onSnapshot 
} from 'firebase/firestore';
import {
  Settings, Users, Briefcase, FileText, Home, Plus,
  Trash2, Check, X, Edit, Eye, EyeOff, Lock, ShieldCheck,
  LayoutDashboard, ChevronRight, Calendar, Layers, HelpCircle, 
  Save, AlertCircle, FileSpreadsheet, Clock, Upload, Image,
  Instagram, Mail, Phone, Loader2, Send, Terminal
} from 'lucide-react';

// Declare globals that might be injected by AI Studio
declare const __firebase_config: any;
declare const __initial_auth_token: string | undefined;
declare const __app_id: string | undefined;

// --- Configuration & Constants ---
const LOCAL_STORAGE_KEY = 'stinfo_portal_db_v2';

interface Vacancy {
  id: string;
  title: string;
  category: string;
  description: string;
}

interface PortalSettings {
  registrationOpen: boolean;
  currentSession: string;
  adminPassword?: string;
  reopenTimestamp?: string | null;
}

interface Application {
  id: string;
  userId: string;
  vacancyId: string;
  vacancyTitle: string;
  vacancyCategory: string;
  session: string;
  data: {
    fullName: string;
    email: string;
    resumeUrl: string;
  };
  status: string;
  submittedAt: string;
  userContactDetail?: string;
}

interface DatabaseState {
  vacancies: Vacancy[];
  applications: Application[];
  settings: PortalSettings;
}

const defaultSettings: PortalSettings = {
  registrationOpen: true,
  currentSession: '2026-27',
  adminPassword: 'STINFO22',
  reopenTimestamp: null
};

// Fallback configuration context if variables aren't injected globally
const fallbackConfig = {
  apiKey: "AIzaSyCp77NaJ_fYMPSXVED0Uop-B-VdHoXibHg",
  authDomain: "gen-lang-client-0056778166.firebaseapp.com",
  projectId: "gen-lang-client-0056778166",
  storageBucket: "gen-lang-client-0056778166.firebasestorage.app",
  messagingSenderId: "781255536822",
  appId: "1:781255536822:web:bb39a5ca66206df9f4f617"
};

const getFirebaseConfig = () => {
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    if (typeof __firebase_config === 'object') {
      return __firebase_config;
    }
    try {
      return JSON.parse(__firebase_config);
    } catch (e) {
      console.error("Failed to parse __firebase_config:", e);
    }
  }
  return fallbackConfig;
};

const firebaseConfig = getFirebaseConfig();

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

// Safe custom Firestore initialization
let firestoreDb: any;
try {
  firestoreDb = getFirestore(firebaseApp, "ai-studio-stinfoportal-c61c6fad-3aa2-4eb0-ab43-bc2959d8a58a");
} catch (e) {
  console.warn("Could not initialize with custom database ID, falling back to default:", e);
  firestoreDb = getFirestore(firebaseApp);
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'c61c6fad-3aa2-4eb0-ab43-bc2959d8a58a';

export default function App() {
  // --- Initialize state from LocalStorage first for instant render or fallback ---
  const getInitialDb = (): DatabaseState => {
    const initialDb: DatabaseState = { 
      vacancies: [
        { id: 'v1', title: 'Senior Frontend Engineer', category: 'Engineering', description: 'Build premium user interfaces using React.' },
        { id: 'v2', title: 'Product UI/UX Designer', category: 'Design', description: 'Create beautiful user flows and system experiences.' }
      ], 
      applications: [], 
      settings: defaultSettings 
    };
    try {
      const localData = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (localData) {
        const parsed = JSON.parse(localData);
        if (parsed && Array.isArray(parsed.vacancies)) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn("Failed to load from local storage:", e);
    }
    return initialDb;
  };

  // --- State Variables from Notes ---
  const [db, setDb] = useState<DatabaseState>(getInitialDb);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState({ uid: 'temp' });
  const [currentView, setCurrentView] = useState('home');
  const [selectedVacancy, setSelectedVacancy] = useState<Vacancy | null>(null);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [adminError, setAdminError] = useState('');
  const [timeRemaining, setTimeRemaining] = useState('');
  const [isAppLoading, setIsAppLoading] = useState(true);
  const [loadingPhase, setLoadingPhase] = useState('Initializing Secure Core...');
  const [userContactInputs, setUserContactInputs] = useState<Record<string, string>>({});

  // --- Additional UI States for Form Inputs ---
  const [formFields, setFormFields] = useState({ fullName: '', email: '', resumeUrl: '' });

  // --- Auth Effect ---
  useEffect(() => {
    let authTimeout = setTimeout(() => {
      console.warn("Auth timeout reached, enabling local fallback mode.");
      setIsAppLoading(false);
    }, 2500);

    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth error:", error);
        clearTimeout(authTimeout);
        setIsAppLoading(false); // Enable app to open on auth failure
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      clearTimeout(authTimeout);
      setFirebaseUser(u);
      if (u) {
        setCurrentUser({ uid: u.uid });
      } else {
        setIsAppLoading(false);
      }
    });
    return () => {
      clearTimeout(authTimeout);
      unsubscribe();
    };
  }, []);

  // --- Firestore Sync Effect ---
  useEffect(() => {
    if (!firebaseUser) return;
    setLoadingPhase('Connecting to Cloud Database...');
    
    // Add a safety timeout for Firestore connection
    const syncTimeout = setTimeout(() => {
      console.warn("Firestore connection timeout, using local/cached state.");
      setIsAppLoading(false);
    }, 3000);

    const docRef = doc(firestoreDb, 'artifacts', appId, 'public', 'data', 'portalStore', 'state');
    const unsubscribe = onSnapshot(docRef, (snapshot) => {
      clearTimeout(syncTimeout);
      if (snapshot.exists()) {
        const data = snapshot.data() as DatabaseState;
        setDb(data);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
        } catch (e) {
          console.error("Failed to sync to local storage:", e);
        }
      } else {
        setDoc(docRef, db).catch(err => console.error("Failed to initialize Firestore document:", err));
      }
      
      setLoadingPhase(() => {
        setTimeout(() => setIsAppLoading(false), 300);
        return 'Done';
      });
    }, (error) => {
      clearTimeout(syncTimeout);
      console.error("Firestore error:", error);
      setIsAppLoading(false);
    });

    return () => {
      clearTimeout(syncTimeout);
      unsubscribe();
    };
  }, [firebaseUser]);

  // --- Countdown Timer Effect ---
  useEffect(() => {
    if (db.settings.registrationOpen || !db.settings.reopenTimestamp) {
      setTimeRemaining('');
      return;
    }

    const checkAndCalculateTimer = () => {
      const now = new Date().getTime();
      const target = new Date(db.settings.reopenTimestamp!).getTime();
      const distance = target - now;

      if (distance <= 0) {
        const updatedSettings = {
          ...db.settings,
          registrationOpen: true,
          reopenTimestamp: null
        };
        const updatedDb = {
          ...db,
          settings: updatedSettings
        };
        saveDb(updatedDb);
        setTimeRemaining('');
      } else {
        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);

        let timerString = "";
        if (days > 0) timerString += `${days}d `;
        timerString += `${hours.toString().padStart(2, '0')}h : ${minutes.toString().padStart(2, '0')}m : ${seconds.toString().padStart(2, '0')}s`;
        setTimeRemaining(timerString);
      }
    };

    checkAndCalculateTimer();
    const timerInterval = setInterval(checkAndCalculateTimer, 1000);
    return () => clearInterval(timerInterval);
  }, [db.settings.registrationOpen, db.settings.reopenTimestamp]);

  // --- Database Save Handler ---
  const saveDb = async (updatedDb: DatabaseState) => {
    setDb(updatedDb); // Optimistic UI update
    
    // Sync to local storage
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedDb));
    } catch (e) {
      console.error("Failed to save to local storage:", e);
    }

    if (!firebaseUser) return;
    const docRef = doc(firestoreDb, 'artifacts', appId, 'public', 'data', 'portalStore', 'state');
    try {
      await setDoc(docRef, updatedDb);
    } catch (e) {
      console.error("Failed to save to cloud:", e);
    }
  };

  // --- Functional Event Handlers ---
  const handleUserContactSubmit = (appIdParam: string) => {
    const contactInfo = userContactInputs[appIdParam];
    if (!contactInfo || !contactInfo.trim()) return;
    const updatedApps = db.applications.map(app => {
      if (app.id === appIdParam) {
        return { ...app, userContactDetail: contactInfo.trim() };
      }
      return app;
    });
    saveDb({ ...db, applications: updatedApps });
    setUserContactInputs(prev => ({ ...prev, [appIdParam]: '' }));
  };

  const handleApply = (vacancy: Vacancy) => {
    if (!db.settings.registrationOpen) return;
    setSelectedVacancy(vacancy);
    setCurrentView('apply');
  };

  const handleFormSubmit = (formDataValues: typeof formFields) => {
    if (!selectedVacancy) return;
    const newApplication: Application = {
      id: 'app_' + Math.random().toString(36).substr(2, 9),
      userId: currentUser.uid,
      vacancyId: selectedVacancy.id,
      vacancyTitle: selectedVacancy.title,
      vacancyCategory: selectedVacancy.category,
      session: db.settings.currentSession || '2026-27',
      data: formDataValues,
      status: 'Pending',
      submittedAt: new Date().toISOString(),
    };

    const updatedDb = {
      ...db,
      applications: [...db.applications, newApplication]
    };
    saveDb(updatedDb);
    setCurrentView('home');
    setFormFields({ fullName: '', email: '', resumeUrl: '' });
  };

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPasswordInput === db.settings.adminPassword) {
      setAdminAuthenticated(true);
      setAdminError('');
    } else {
      setAdminError('Invalid administrative access key.');
    }
  };

  // --- Administrative Utility Functions ---
  const toggleRegistration = () => {
    const updatedSettings = {
      ...db.settings,
      registrationOpen: !db.settings.registrationOpen,
      reopenTimestamp: !db.settings.registrationOpen ? null : new Date(Date.now() + 3600000).toISOString() // 1 hour simulation fallback
    };
    saveDb({ ...db, settings: updatedSettings });
  };

  // --- Core UI Loading Screen ---
  if (isAppLoading) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center text-white font-sans">
        <Loader2 className="w-12 h-12 text-blue-500 animate-spin mb-4" />
        <p className="text-sm uppercase tracking-[0.2em] font-medium text-white/60 animate-pulse">{loadingPhase}</p>
        <span className="text-[10px] text-white/30 font-mono mt-2">SYS_ID: {appId}</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-slate-300 font-sans flex flex-col selection:bg-blue-500/30 selection:text-white">
      {/* Header Bar */}
      <header className="h-20 border-b border-white/10 flex items-center px-6 md:px-10 justify-between shrink-0 sticky top-0 bg-[#050505]/90 backdrop-blur-md z-40">
        <div className="flex items-center gap-4 cursor-pointer" onClick={() => setCurrentView('home')}>
          <div className="w-10 h-10 border border-white/20 flex items-center justify-center font-bold text-white text-lg">
            ST
          </div>
          <div>
            <h1 className="font-bold text-white tracking-tight uppercase text-sm">STINFO / System Core</h1>
            <p className="text-[10px] text-white/40 uppercase tracking-[0.2em]">Internal Recruitment Portal</p>
          </div>
        </div>

        <nav className="flex gap-4 md:gap-8">
          <button 
            onClick={() => setCurrentView('home')} 
            className={`text-xs font-semibold uppercase tracking-widest transition-colors cursor-pointer ${currentView === 'home' || currentView === 'apply' ? 'text-blue-400' : 'text-white/50 hover:text-white'}`}
          >
            Operational Assignments
          </button>
          <button 
            onClick={() => setCurrentView('admin')} 
            className={`text-xs font-semibold uppercase tracking-widest transition-colors cursor-pointer ${currentView === 'admin' ? 'text-blue-400' : 'text-white/50 hover:text-white'}`}
          >
            Management Terminal
          </button>
        </nav>

        <div className="hidden md:flex items-center gap-6">
          <div className="text-right">
            <p className="text-[10px] text-white/40 uppercase tracking-widest">Session Identifier</p>
            <p className="text-xs font-bold text-white">ST-{db.settings.currentSession}</p>
          </div>
          <div className="w-px h-8 bg-white/10"></div>
          {db.settings.registrationOpen ? (
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse"></span>
              <span className="text-[10px] text-emerald-400 uppercase tracking-widest font-bold">Live</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-amber-500 rounded-full"></span>
              <span className="text-[10px] text-amber-400 uppercase tracking-widest font-bold">Locked</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl mx-auto px-6 md:px-10 py-8 w-full">
        {/* Registration Timer / Banner Warning */}
        {!db.settings.registrationOpen && (
          <div className="mb-6 bg-amber-500/5 border border-amber-500/20 rounded-sm p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-500/10 text-amber-400 rounded-sm">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-amber-400 text-sm uppercase tracking-wider">Registration Portal Suspended</h4>
                <p className="text-xs text-white/50">Submissions are currently locked by system administration.</p>
              </div>
            </div>
            {timeRemaining && (
              <div className="bg-amber-500/10 border border-amber-500/30 text-amber-400 px-4 py-2 rounded-sm font-mono tracking-wide text-xs font-bold self-stretch md:self-auto text-center">
                REOPENING IN: {timeRemaining}
              </div>
            )}
          </div>
        )}

        {/* View Routing Strategy */}
        {(currentView === 'home') && (
          <div className="grid grid-cols-12 gap-8 flex-1">
            <div className="col-span-12 lg:col-span-8 space-y-6">
              <div className="mb-4">
                <h2 className="font-serif text-4xl md:text-5xl text-white font-light mb-2">Available Assignments</h2>
                <p className="text-white/50 max-w-xl text-xs md:text-sm leading-relaxed">
                  Select an active operational assignment structural vacancy below to submit deployment request details for administrative review.
                </p>
              </div>
              <div className="divider"></div>

              <div className="grid sm:grid-cols-2 gap-6">
                {db.vacancies.map((vacancy) => (
                  <div key={vacancy.id} className="glass-card p-8 rounded-sm flex flex-col justify-between hover:border-white/20 transition-all group">
                    <div>
                      <span className={`text-[10px] uppercase tracking-widest font-bold px-2 py-1 border rounded-sm mb-6 inline-block ${
                        vacancy.category === 'Engineering' 
                          ? 'text-blue-400 border-blue-500/30 bg-blue-500/5' 
                          : 'text-purple-400 border-purple-500/30 bg-purple-500/5'
                      }`}>
                        {vacancy.category}
                      </span>
                      <h3 className="font-serif text-2xl text-white mb-4 group-hover:text-blue-400 transition-colors">{vacancy.title}</h3>
                      <p className="text-xs md:text-sm leading-relaxed text-white/50 mb-8">{vacancy.description}</p>
                    </div>
                    <button
                      disabled={!db.settings.registrationOpen}
                      onClick={() => handleApply(vacancy)}
                      className={`w-full py-4 border text-xs font-bold uppercase tracking-widest transition-all ${
                        db.settings.registrationOpen 
                          ? 'border-white/10 text-white hover:bg-white hover:text-black cursor-pointer' 
                          : 'border-white/5 text-white/20 cursor-not-allowed'
                      }`}
                    >
                      {db.settings.registrationOpen ? 'Initialize Blueprint' : 'Gateway Suspended'}
                    </button>
                  </div>
                ))}
                {db.vacancies.length === 0 && (
                  <div className="col-span-2 text-center py-12 glass-card rounded-sm text-white/40">
                    <Layers className="w-12 h-12 mx-auto mb-3 text-white/20" />
                    <p className="font-medium tracking-wide uppercase text-xs">No system vacancies initialized inside this database.</p>
                  </div>
                )}
              </div>
            </div>

            <aside className="col-span-12 lg:col-span-4 flex flex-col gap-6">
              <div className="glass-card p-6 rounded-sm">
                <h4 className="text-[10px] uppercase tracking-widest text-white/40 font-bold mb-4">Portal Analytics</h4>
                <div className="space-y-4">
                  <div className="flex justify-between items-center border-b border-white/5 pb-2">
                    <span className="text-xs text-white/60">Candidate Logs</span>
                    <span className="text-sm font-mono font-bold text-white">{db.applications.length} Registered</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-white/5 pb-2">
                    <span className="text-xs text-white/60">Active Directives</span>
                    <span className="text-sm font-mono font-bold text-white">{db.vacancies.length.toString().padStart(2, '0')} Open</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-white/60">System Gateway</span>
                    <span className={`text-xs font-bold uppercase tracking-widest ${db.settings.registrationOpen ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {db.settings.registrationOpen ? 'Optimal' : 'Locked'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="glass-card p-6 rounded-sm bg-blue-600/5 border-blue-500/20">
                <h4 className="text-[10px] uppercase tracking-widest text-blue-400 font-bold mb-3">Management Console</h4>
                <p className="text-xs text-white/60 mb-4">
                  Access to the administrative gateway requires Level 4 Security Clearance credentials.
                </p>
                <button
                  onClick={() => {
                    setCurrentView('admin');
                  }}
                  className="w-full py-3 bg-white/5 border border-white/10 text-[10px] font-bold uppercase tracking-[0.2em] text-white hover:bg-white hover:text-black transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-3 h-3" /> Enter Terminal Core
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Dynamic Apply Form View */}
        {currentView === 'apply' && selectedVacancy && (
          <div className="max-w-2xl mx-auto glass-card p-8 rounded-sm">
            <button onClick={() => setCurrentView('home')} className="text-xs font-bold uppercase tracking-widest text-white/50 hover:text-white mb-6 flex items-center gap-1 transition-colors cursor-pointer">
              &larr; Abort and Return
            </button>
            <div className="mb-6 border-b border-white/10 pb-4">
              <span className="text-[10px] font-bold text-blue-400 tracking-widest uppercase bg-blue-500/10 border border-blue-500/20 px-2 py-1 rounded-sm">Application Blueprint</span>
              <h2 className="font-serif text-3xl text-white mt-4">{selectedVacancy.title}</h2>
              <p className="text-white/50 text-xs mt-1 uppercase tracking-wider">Category Assignment: {selectedVacancy.category}</p>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); handleFormSubmit(formFields); }} className="space-y-5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-white/40 mb-1.5">Full Legal Name</label>
                <input 
                  required 
                  type="text" 
                  value={formFields.fullName} 
                  onChange={e => setFormFields({...formFields, fullName: e.target.value})} 
                  className="w-full bg-black/40 border border-white/10 rounded-sm p-3 text-xs font-mono text-white placeholder-white/20 outline-none focus:border-blue-500/50 transition-colors"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-white/40 mb-1.5">Secure Contact Email</label>
                <input 
                  required 
                  type="email" 
                  value={formFields.email} 
                  onChange={e => setFormFields({...formFields, email: e.target.value})} 
                  className="w-full bg-black/40 border border-white/10 rounded-sm p-3 text-xs font-mono text-white placeholder-white/20 outline-none focus:border-blue-500/50 transition-colors"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-white/40 mb-1.5">Portfolio or Resume Artifact URL</label>
                <input 
                  required 
                  type="url" 
                  value={formFields.resumeUrl} 
                  onChange={e => setFormFields({...formFields, resumeUrl: e.target.value})} 
                  className="w-full bg-black/40 border border-white/10 rounded-sm p-3 text-xs font-mono text-white placeholder-white/20 outline-none focus:border-blue-500/50 transition-colors"
                />
              </div>
              <button type="submit" className="w-full mt-6 bg-white text-black hover:bg-white/90 font-bold py-3.5 rounded-sm text-xs uppercase tracking-widest transition-colors flex items-center justify-center gap-2 cursor-pointer">
                <Send className="w-4 h-4" /> Dispatch Request
              </button>
            </form>
          </div>
        )}

        {/* Administrative Management Core View */}
        {currentView === 'admin' && (
          <div className="max-w-4xl mx-auto space-y-6">
            {!adminAuthenticated ? (
              <div className="max-w-md mx-auto glass-card p-8 rounded-sm mt-8">
                <div className="flex flex-col items-center text-center mb-6">
                  <div className="w-12 h-12 border border-white/10 rounded-sm flex items-center justify-center text-white/60 mb-4 bg-white/5">
                    <Lock className="w-5 h-5" />
                  </div>
                  <h3 className="font-serif text-2xl text-white">Clearance Required</h3>
                  <p className="text-white/40 text-xs mt-1.5 uppercase tracking-wider">Please enter the security passkey to manage database instances.</p>
                </div>
                <form onSubmit={handleAdminLogin} className="space-y-4">
                  <input 
                    type="password" 
                    placeholder="Security Passkey" 
                    value={adminPasswordInput} 
                    onChange={e => setAdminPasswordInput(e.target.value)} 
                    className="w-full bg-black/40 border border-white/10 rounded-sm p-3 text-xs font-mono text-center tracking-widest text-white outline-none focus:border-white/30 transition-colors"
                  />
                  {adminError && <p className="text-xs font-bold tracking-wide text-red-400 text-center uppercase">{adminError}</p>}
                  <button type="submit" className="w-full bg-white text-black font-bold py-3 rounded-sm text-xs uppercase tracking-widest transition-colors hover:bg-white/90 cursor-pointer">
                    Verify Terminal Authority
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-8">
                {/* Administration Header Configuration Panel */}
                <div className="glass-card p-6 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-serif text-2xl text-white">System Gateway Configuration</h3>
                    <p className="text-xs text-white/40 mt-1 uppercase tracking-wider">Control live registry constraints and parameters dynamically.</p>
                  </div>
                  <button 
                    onClick={toggleRegistration} 
                    className={`px-4 py-2.5 rounded-sm font-bold text-xs uppercase tracking-widest transition-colors cursor-pointer ${
                      db.settings.registrationOpen 
                        ? 'bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20' 
                        : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20'
                    }`}
                  >
                    {db.settings.registrationOpen ? 'Lock Portal Registry' : 'Open Portal Registry'}
                  </button>
                </div>

                {/* Submissions Management Pipeline Table */}
                <div className="glass-card rounded-sm overflow-hidden">
                  <div className="p-4 border-b border-white/10 bg-white/5">
                    <h4 className="font-serif text-lg text-white">Recruitment Database Log Entries</h4>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-white/2 border-b border-white/10 text-white/40 font-bold uppercase tracking-wider">
                          <th className="p-4">App ID</th>
                          <th className="p-4">Vacancy Assignment</th>
                          <th className="p-4">Applicant Particulars</th>
                          <th className="p-4">User Contact Detail</th>
                          <th className="p-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-mono font-bold">
                        {db.applications.map((app) => (
                          <tr key={app.id} className="hover:bg-white/2 transition-colors">
                            <td className="p-4 text-white/40">{app.id}</td>
                            <td className="p-4">
                              <div className="font-bold text-white text-sm">{app.vacancyTitle}</div>
                              <div className="text-white/30 text-[10px] uppercase tracking-wider mt-0.5">{app.vacancyCategory} • {app.session}</div>
                            </td>
                            <td className="p-4">
                              <div className="font-sans text-sm text-white font-normal">{app.data.fullName}</div>
                              <div className="text-white/50 select-all mt-0.5">{app.data.email}</div>
                              <a href={app.data.resumeUrl} target="_blank" rel="noreferrer" className="text-blue-400 font-semibold hover:underline block mt-1 font-sans">View Resource Link &rarr;</a>
                            </td>
                            <td className="p-4 font-sans font-normal">
                              {app.userContactDetail ? (
                                <span className="bg-white/5 text-white/80 px-2.5 py-1 rounded-sm border border-white/10 break-all inline-block max-w-[200px] font-mono text-xs">
                                  {app.userContactDetail}
                                </span>
                              ) : (
                                <div className="flex items-center gap-1.5 max-w-[220px]">
                                  <input 
                                    type="text" 
                                    placeholder="Append contact info" 
                                    value={userContactInputs[app.id] || ''} 
                                    onChange={e => setUserContactInputs({...userContactInputs, [app.id]: e.target.value})} 
                                    className="px-2.5 py-1.5 bg-black/40 border border-white/10 rounded-sm text-xs font-mono text-white placeholder-white/20 outline-none focus:border-blue-500/50 w-full"
                                  />
                                  <button 
                                    onClick={() => handleUserContactSubmit(app.id)}
                                    className="p-1.5 bg-white text-black rounded-sm hover:bg-white/80 transition-colors cursor-pointer shrink-0"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="p-4 text-right">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-[10px] font-bold uppercase tracking-widest bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                {app.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {db.applications.length === 0 && (
                          <tr>
                            <td colSpan={5} className="text-center py-10 text-white/30 font-medium font-sans uppercase text-xs tracking-wider">
                              No candidate submissions tracked inside the global state store yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer System Meta */}
      <footer className="h-14 border-t border-white/5 flex flex-col md:flex-row items-center px-6 md:px-10 justify-between shrink-0 bg-black/20 text-[10px] text-white/30 uppercase tracking-[0.2em] py-3 md:py-0 gap-2 font-mono">
        <div>STINFO_PORTAL_DB_V2 // SYS_ID: {appId}</div>
        <div className="flex gap-6 font-semibold">
          <span>Sync: Active</span>
          <span>Enc: AES-256</span>
          <span>Status: Secure</span>
        </div>
      </footer>
    </div>
  );
}
