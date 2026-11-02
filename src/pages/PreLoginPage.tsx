import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Radio,
  ArrowRight,
  Lock,
  Mail,
  User,
  Home,
  Globe,
  CheckCircle2,
  EyeOff,
  Cpu,
  HeartPulse,
  Siren,
  Play,
  Activity,
  KeyRound,
  HeartHandshake,
  PhoneCall,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';

interface PreLoginPageProps {
  onLoginSuccess?: () => void;
}

const ELDERLY_CARE_VIDEOS = [
  {
    id: 'living-room-care',
    shortLabel: 'Living Room Care',
    title: 'Home Nurse & Senior Living Room Care',
    subtitle: 'Nurse assisting an elderly resident in the living room — monitored via 60GHz radar',
    roomTag: 'Living Room • EPO Sense #001',
    postureTag: 'Sitting Safely',
    hr: '72 bpm',
    resp: '16 rpm',
    url: 'https://assets.mixkit.co/videos/5798/5798-720.mp4',
    poster:
      'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?auto=format&fit=crop&w=1600&q=80',
  },
  {
    id: 'bedtime-mobility',
    shortLabel: 'Bedtime Safety',
    title: 'Assisted Bedtime & Fall Prevention',
    subtitle: 'Elder-care nurse helping a senior resident safely to bed with bed-exit tracking',
    roomTag: 'Master Bedroom • EPO Sense #002',
    postureTag: 'Supported Transfer',
    hr: '70 bpm',
    resp: '15 rpm',
    url: 'https://assets.mixkit.co/videos/5768/5768-720.mp4',
    poster:
      'https://images.unsplash.com/photo-1581579438747-1dc8d17bbce4?auto=format&fit=crop&w=1600&q=80',
  },
  {
    id: 'connected-caregiver',
    shortLabel: 'Caregiver App',
    title: 'Connected Caregiver & Mobile Check-In',
    subtitle: 'Nurse and senior resident reviewing daily health updates on the EPO Caregiver App',
    roomTag: 'Study / Lounge • EPO Sense #003',
    postureTag: 'Active Engagement',
    hr: '74 bpm',
    resp: '17 rpm',
    url: 'https://assets.mixkit.co/videos/5790/5790-720.mp4',
    poster:
      'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1600&q=80',
  },
  {
    id: 'family-visit',
    shortLabel: 'Family Visit',
    title: 'Family Peace of Mind & Independent Living',
    subtitle: 'Granddaughter visiting her grandmother at home with 24/7 non-intrusive protection',
    roomTag: 'Sunroom • EPO Sense #004',
    postureTag: 'Standing / Social',
    hr: '75 bpm',
    resp: '16 rpm',
    url: 'https://assets.mixkit.co/videos/22226/22226-720.mp4',
    poster:
      'https://images.unsplash.com/photo-1544027993-37dbfe43562a?auto=format&fit=crop&w=1600&q=80',
  },
];

const QUICK_DEMO_ROLES = [
  {
    email: 'anantha.p@epo-health.in',
    role: 'Household Owner',
    name: 'Anantha Padmanabhan',
    region: '🇮🇳 Trivandrum, India',
    badge: 'Full Access & Billing',
  },
  {
    email: 'priya.menon@munich-care.eu',
    role: 'Primary Caregiver',
    name: 'Priya Menon',
    region: '🇪🇺 Munich, Germany',
    badge: 'Clinical & Emergency Ops',
  },
  {
    email: 'kavitha.rn@trivandrumhomecare.in',
    role: 'Secondary Caregiver',
    name: 'Nurse Kavitha R.',
    region: '🇮🇳 Kerala Home Care',
    badge: 'Shift Responder',
  },
  {
    email: 'dr.meera@kimshealth.org',
    role: 'Family Viewer',
    name: 'Dr. Meera Nair',
    region: '🇮🇳 Read-Only Physician',
    badge: 'Telemetry Viewer',
  },
  {
    email: 'admin@epo-platform.io',
    role: 'EPO Administrator',
    name: 'Platform Security Admin',
    region: '🌐 EU & India Multi-Tenant',
    badge: 'System Governance',
  },
];

export function PreLoginPage({ onLoginSuccess }: PreLoginPageProps) {
  const navigate = useNavigate();
  const {
    switchDemoRoleAccount,
    initializeBackendSync,
    setCurrentHousehold,
    addToast,
    residents,
  } = useEpoStore();

  const [authTab, setAuthTab] = useState<'signin' | 'register' | 'demo'>('signin');
  const [videoIdx, setVideoIdx] = useState(0);
  const [regionPreview, setRegionPreview] = useState<'IN' | 'EU'>('IN');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sign In form state
  const [loginEmail, setLoginEmail] = useState('anantha.p@epo-health.in');
  const [loginPassword, setLoginPassword] = useState('EPO@Care2026!');
  const [rememberMe, setRememberMe] = useState(true);
  const [resetSent, setResetSent] = useState(false);

  // Register Household form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regHousehold, setRegHousehold] = useState('');
  const [regRegion, setRegRegion] = useState<'IN' | 'EU'>('IN');
  const [regConsent, setRegConsent] = useState(true);

  const activeVideo = ELDERLY_CARE_VIDEOS[videoIdx] ?? ELDERLY_CARE_VIDEOS[0];

  const completeEntryToApp = () => {
    sessionStorage.setItem('epo_authenticated', 'true');
    if (onLoginSuccess) {
      onLoginSuccess();
    }
    navigate('/');
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await initializeBackendSync(loginEmail.trim(), loginPassword);
      addToast({
        title: 'Signed in to EPO Elderly Care',
        description: `Welcome back, ${loginEmail.trim()}`,
        variant: 'success',
      });
      completeEntryToApp();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regConsent) {
      addToast({
        title: 'Privacy Consent Required',
        description: 'Please accept the GDPR / India DPDP Act 2023 camera-free radar terms.',
        variant: 'warning',
      });
      return;
    }
    setIsSubmitting(true);
    try {
      await initializeBackendSync('anantha.p@epo-health.in', 'EPO@Care2026!');
      if (regRegion === 'EU') {
        setCurrentHousehold('hh-munich');
      } else {
        setCurrentHousehold('hh-trivandrum');
      }
      addToast({
        title: 'Household Workspace Created',
        description: `Welcome ${regName || 'Caregiver'}! ${regHousehold || 'Your household'} is now active.`,
        variant: 'success',
      });
      completeEntryToApp();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickRoleLogin = async (email: string, roleLabel: string) => {
    setIsSubmitting(true);
    try {
      const pwd = email === 'admin@epo-platform.io' ? 'EPO@Admin2026!' : 'EPO@Care2026!';
      await switchDemoRoleAccount(email, pwd);
      addToast({
        title: `Signed in as ${roleLabel}`,
        description: `Active account: ${email}`,
        variant: 'success',
      });
      completeEntryToApp();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F4F6F8] text-slate-900 flex flex-col relative overflow-x-hidden">
      {/* Subtle Ambient Elderly Care Video in Full Page Background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none">
        <video
          key={`ambient-${activeVideo.url}`}
          src={activeVideo.url}
          poster={activeVideo.poster}
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-full object-cover opacity-18 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-white/88 via-[#F4F6F8]/90 to-[#F4F6F8]/94 backdrop-blur-[2px]" />
      </div>

      {/* Top Enterprise Healthcare Navigation Bar (Mobile & Desktop Aligned) */}
      <header className="sticky top-0 z-40 h-16 sm:h-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3.5 sm:px-8 lg:px-12 flex items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#06281E] flex items-center justify-center shadow-sm shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-lg sm:text-xl tracking-tight text-[#06281E]">
                EPO
              </span>
              <span className="hidden md:inline-block px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-emerald-50 text-[#0E7C55] border border-emerald-200">
                Intelligent Elderly Care
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-500 leading-tight truncate">
              60GHz Radar Safety • India &amp; EU
            </p>
          </div>
        </div>

        <nav className="hidden xl:flex items-center gap-7 text-xs font-bold text-slate-600">
          <a href="#care-video-showcase" className="hover:text-[#0E7C55] transition-colors">
            Elderly Care Video
          </a>
          <a href="#radar-architecture" className="hover:text-[#0E7C55] transition-colors">
            60GHz Radar Privacy
          </a>
          <a href="#live-residents" className="hover:text-[#0E7C55] transition-colors">
            Live Room Telemetry
          </a>
          <a href="#care-plans" className="hover:text-[#0E7C55] transition-colors">
            Plans &amp; Pricing
          </a>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {/* Region Switcher (Responsive on both Mobile & Desktop) */}
          <div className="flex items-center bg-slate-100 p-0.5 sm:p-1 rounded-xl border border-slate-200 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => setRegionPreview('IN')}
              className={`px-2 sm:px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                regionPreview === 'IN'
                  ? 'bg-white text-[#06281E] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              🇮🇳 <span className="hidden sm:inline">India</span> (INR)
            </button>
            <button
              type="button"
              onClick={() => setRegionPreview('EU')}
              className={`px-2 sm:px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                regionPreview === 'EU'
                  ? 'bg-white text-[#06281E] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              🇪🇺 <span className="hidden sm:inline">EU</span> (EUR)
            </button>
          </div>

          {/* Mobile Quick Scroll to Sign In Card */}
          <a
            href="#auth-portal"
            className="lg:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0E7C55] text-white text-xs font-bold shadow-xs"
          >
            <Lock className="w-3 h-3" />
            Sign In
          </a>
        </div>
      </header>

      {/* Main Split-Screen Hero Section */}
      <main className="relative z-10 flex-1">
        <section
          id="care-video-showcase"
          className="max-w-7xl mx-auto px-3.5 sm:px-8 lg:px-12 py-5 sm:py-8 lg:py-12"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-start">
            {/* Left Column (7 cols): Headline + Crystal-Clear Elderly Care Video Showcase */}
            <div className="lg:col-span-7 space-y-5 sm:space-y-6 min-w-0">
              <div className="space-y-2.5 sm:space-y-3">
                <div className="inline-flex flex-wrap items-center gap-1.5 sm:gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#0E7C55] text-[11px] sm:text-xs font-bold">
                  <span className="w-2 h-2 rounded-full bg-[#0E7C55] animate-pulse shrink-0" />
                  <span>Compassionate Senior Care • 100% Camera-Free 60GHz Radar</span>
                </div>

                <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 tracking-tight leading-[1.18] sm:leading-[1.15]">
                  Protecting Seniors at Home with{' '}
                  <span className="text-[#0E7C55]">Dignity, Privacy &amp; Instant Care.</span>
                </h1>

                <p className="text-xs sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  EPO combines compassionate home nursing workflows with non-intrusive TI IWRL6432
                  60GHz radar fall detection and autonomous ESP32-S3 edge safety — keeping families
                  and clinicians connected across India and the European Union without a single
                  camera.
                </p>
              </div>

              {/* Crystal-Clear Elderly Care Video Player Card (Responsive HUD for Mobile & Desktop) */}
              <div className="rounded-2xl sm:rounded-3xl overflow-hidden bg-[#06281E] border border-slate-200 shadow-xl">
                <div className="relative aspect-16/10 sm:aspect-16/9 w-full bg-slate-900 overflow-hidden">
                  <video
                    key={activeVideo.url}
                    src={activeVideo.url}
                    poster={activeVideo.poster}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  {/* Subtle top & bottom gradient only for HUD legibility */}
                  <div className="absolute inset-x-0 top-0 h-14 sm:h-20 bg-gradient-to-b from-slate-950/65 to-transparent pointer-events-none" />
                  <div className="hidden sm:block absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent pointer-events-none" />

                  {/* Top-Left Live Radar Room Badge */}
                  <div className="absolute top-2.5 left-2.5 sm:top-4 sm:left-4 flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-[#06281E]/85 backdrop-blur-md border border-emerald-400/30 text-white text-[10px] sm:text-xs font-bold shadow-md">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
                    <span className="truncate">{activeVideo.roomTag}</span>
                  </div>

                  {/* Top-Right Privacy Badge */}
                  <div className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-white/92 backdrop-blur-md text-[#06281E] text-[10px] sm:text-xs font-extrabold shadow-md">
                    <EyeOff className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0E7C55] shrink-0" />
                    <span>No Camera</span>
                  </div>

                  {/* Desktop Floating Bottom Telemetry Overlay */}
                  <div className="hidden sm:flex absolute bottom-3.5 inset-x-4 items-end justify-between gap-3 text-white">
                    <div className="min-w-0">
                      <p className="text-base font-extrabold drop-shadow-xs truncate">
                        {activeVideo.title}
                      </p>
                      <p className="text-xs text-emerald-100/90 truncate">{activeVideo.subtitle}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="px-2.5 py-1 rounded-lg bg-[#0E7C55]/90 backdrop-blur-md text-[11px] font-bold">
                        {activeVideo.postureTag}
                      </div>
                      <div className="px-2.5 py-1 rounded-lg bg-slate-900/80 backdrop-blur-md text-[11px] font-bold flex items-center gap-1">
                        <HeartPulse className="w-3.5 h-3.5 text-emerald-400" />
                        {activeVideo.hr}
                      </div>
                      <div className="px-2.5 py-1 rounded-lg bg-slate-900/80 backdrop-blur-md text-[11px] font-bold flex items-center gap-1">
                        <Activity className="w-3.5 h-3.5 text-emerald-400" />
                        {activeVideo.resp}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mobile Dedicated Caption & Telemetry Bar (Keeps Video 100% Unobstructed on Phones) */}
                <div className="sm:hidden px-3.5 py-3 bg-[#041B14] border-t border-emerald-500/20 space-y-2 text-white">
                  <div>
                    <p className="text-xs font-extrabold text-white">{activeVideo.title}</p>
                    <p className="text-[11px] text-emerald-100/80 leading-snug mt-0.5">
                      {activeVideo.subtitle}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-[#0E7C55] text-[10px] font-bold text-white">
                      {activeVideo.postureTag}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold text-emerald-200 flex items-center gap-1">
                      <HeartPulse className="w-3 h-3 text-emerald-400" />
                      {activeVideo.hr}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold text-emerald-200 flex items-center gap-1">
                      <Activity className="w-3 h-3 text-emerald-400" />
                      {activeVideo.resp}
                    </span>
                  </div>
                </div>

                {/* Video Scene Selector Strip (2x2 Grid on Mobile, Flex Row on Tablet/Desktop) */}
                <div className="p-3 sm:p-3.5 bg-[#06281E] border-t border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-emerald-200 flex items-center gap-1.5 shrink-0">
                    <Play className="w-3.5 h-3.5 fill-emerald-400 text-emerald-400 shrink-0" />
                    Select Elderly Care Video:
                  </span>
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
                    {ELDERLY_CARE_VIDEOS.map((scene, idx) => (
                      <button
                        key={scene.id}
                        type="button"
                        onClick={() => setVideoIdx(idx)}
                        className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all text-center truncate cursor-pointer ${
                          videoIdx === idx
                            ? 'bg-[#0E7C55] text-white shadow-xs border border-emerald-300/40'
                            : 'bg-white/10 text-emerald-100 hover:bg-white/20'
                        }`}
                      >
                        {idx + 1}. {scene.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4 Compact Clinical Trust Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                  <p className="text-base sm:text-lg font-extrabold text-[#0E7C55]">97.1%</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
                    Fall Sensitivity (Synthetic Split)
                  </p>
                </div>
                <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                  <p className="text-base sm:text-lg font-extrabold text-slate-900">&lt; 1.0 sec</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
                    ESP32-S3 Edge Fall Alert
                  </p>
                </div>
                <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                  <p className="text-base sm:text-lg font-extrabold text-[#0E7C55]">24/7 Offline</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
                    Autonomous Local Siren
                  </p>
                </div>
                <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                  <p className="text-base sm:text-lg font-extrabold text-slate-900">
                    GDPR &amp; DPDP
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
                    EU &amp; India Sovereign Data
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column (5 cols): Clean White & Dark-Emerald Authentication Card */}
            <div id="auth-portal" className="lg:col-span-5 lg:sticky lg:top-24 min-w-0 w-full">
              <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
                {/* Dark Emerald Header */}
                <div className="bg-[#06281E] px-4 sm:px-6 py-4 sm:py-5 text-white">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
                        <HeartHandshake className="w-5 h-5 text-emerald-300" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                          Caregiver &amp; Family Sign In
                        </h2>
                        <p className="text-[11px] text-emerald-200/80 truncate">
                          Access live room monitoring &amp; fall alerts
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1 shrink-0">
                      <Lock className="w-3 h-3" />
                      TLS 1.3
                    </span>
                  </div>

                  {/* Segmented Tab Switcher (Perfectly aligned on 320px+ screens) */}
                  <div className="grid grid-cols-3 gap-1 bg-[#041B14] p-1 rounded-xl mt-3.5 sm:mt-4 border border-emerald-500/20">
                    <button
                      type="button"
                      onClick={() => setAuthTab('signin')}
                      className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all truncate cursor-pointer ${
                        authTab === 'signin'
                          ? 'bg-[#0E7C55] text-white shadow-xs'
                          : 'text-emerald-200/75 hover:text-white'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthTab('register')}
                      className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all truncate cursor-pointer ${
                        authTab === 'register'
                          ? 'bg-[#0E7C55] text-white shadow-xs'
                          : 'text-emerald-200/75 hover:text-white'
                      }`}
                    >
                      New Household
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthTab('demo')}
                      className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all truncate cursor-pointer ${
                        authTab === 'demo'
                          ? 'bg-[#0E7C55] text-white shadow-xs'
                          : 'text-emerald-200/75 hover:text-white'
                      }`}
                    >
                      1-Click Roles
                    </button>
                  </div>
                </div>

                {/* Form Content */}
                <div className="p-4 sm:p-6">
                  {authTab === 'signin' && (
                    <form onSubmit={handleSignInSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Caregiver or Family Email
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                          <input
                            type="email"
                            required
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="anantha.p@epo-health.in"
                            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-slate-900 focus:outline-none focus:border-[#0E7C55]"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-bold text-slate-700">Password</label>
                          <button
                            type="button"
                            onClick={() => setResetSent(true)}
                            className="text-xs font-semibold text-[#0E7C55] hover:underline cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                          <input
                            type="password"
                            required
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="••••••••••••"
                            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-slate-900 focus:outline-none focus:border-[#0E7C55]"
                          />
                        </div>
                      </div>

                      {resetSent && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-[#0E7C55] font-medium">
                          Password reset link sent to <strong>{loginEmail}</strong>.
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="rounded border-slate-300 text-[#0E7C55] focus:ring-[#0E7C55]"
                          />
                          <span>Remember caregiver station</span>
                        </label>
                        <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          Cognito / JWT Ready
                        </span>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3 px-4 rounded-xl bg-[#0E7C55] hover:bg-[#0b6444] text-white font-bold text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {isSubmitting ? 'Signing In...' : 'Sign In to Care Dashboard'}
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      {/* Quick 2-Button Role Shortcut right inside Sign In tab */}
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold">Instant Demo Access:</span>
                          <button
                            type="button"
                            onClick={() => setAuthTab('demo')}
                            className="font-bold text-[#0E7C55] hover:underline cursor-pointer"
                          >
                            All 5 RBAC roles →
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickRoleLogin('anantha.p@epo-health.in', 'Household Owner')
                            }
                            className="p-2.5 rounded-xl border border-slate-200 hover:border-[#0E7C55] hover:bg-emerald-50/40 text-left transition-colors cursor-pointer"
                          >
                            <p className="text-xs font-bold text-slate-800">🇮🇳 Household Owner</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              Trivandrum Residence
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickRoleLogin(
                                'priya.menon@munich-care.eu',
                                'Primary Caregiver'
                              )
                            }
                            className="p-2.5 rounded-xl border border-slate-200 hover:border-[#0E7C55] hover:bg-emerald-50/40 text-left transition-colors cursor-pointer"
                          >
                            <p className="text-xs font-bold text-slate-800">🇪🇺 Primary Caregiver</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              Munich Senior Care
                            </p>
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {authTab === 'register' && (
                    <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Your Full Name
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              required
                              value={regName}
                              onChange={(e) => setRegName(e.target.value)}
                              placeholder="Dr. Anantha Nair"
                              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-[#0E7C55]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Email Address
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="email"
                              required
                              value={regEmail}
                              onChange={(e) => setRegEmail(e.target.value)}
                              placeholder="care@family.eu"
                              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-[#0E7C55]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Household Name
                          </label>
                          <div className="relative">
                            <Home className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              required
                              value={regHousehold}
                              onChange={(e) => setRegHousehold(e.target.value)}
                              placeholder="Nair Family Home"
                              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-[#0E7C55]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Region &amp; Compliance
                          </label>
                          <div className="relative">
                            <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <select
                              value={regRegion}
                              onChange={(e) => setRegRegion(e.target.value as 'IN' | 'EU')}
                              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#0E7C55]"
                            >
                              <option value="IN">🇮🇳 India (DPDP Act)</option>
                              <option value="EU">🇪🇺 EU (GDPR Frankfurt)</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Create Password
                        </label>
                        <input
                          type="password"
                          required
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimum 10 characters"
                          className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-[#0E7C55]"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={regConsent}
                          onChange={(e) => setRegConsent(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-[#0E7C55]"
                        />
                        <span>
                          I consent to camera-free 60GHz radar telemetry processing under{' '}
                          <strong>EU GDPR</strong> and <strong>India DPDP Act 2023</strong>.
                        </span>
                      </label>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3 px-4 rounded-xl bg-[#0E7C55] hover:bg-[#0b6444] text-white font-bold text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        Create Household &amp; Launch Dashboard
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>
                  )}

                  {authTab === 'demo' && (
                    <div className="space-y-2.5">
                      <p className="text-xs text-slate-500 mb-2">
                        Click any role below to sign in immediately with pre-configured permissions:
                      </p>
                      {QUICK_DEMO_ROLES.map((item) => (
                        <button
                          key={item.email}
                          type="button"
                          onClick={() => handleQuickRoleLogin(item.email, item.role)}
                          className="w-full p-3 rounded-xl border border-slate-200 hover:border-[#0E7C55] hover:bg-emerald-50/40 transition-all flex items-center justify-between gap-2 text-left group cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-extrabold text-slate-900 group-hover:text-[#0E7C55]">
                                {item.role}
                              </span>
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-[#0E7C55]">
                                {item.badge}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {item.name} • {item.region}
                            </p>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0E7C55] group-hover:translate-x-0.5 transition-transform shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: 60GHz Radar Elderly Care Bento Grid */}
        <section
          id="radar-architecture"
          className="py-10 sm:py-12 px-3.5 sm:px-8 lg:px-12 bg-white/90 border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0E7C55]">
                  Clinical &amp; Home Care Technology
                </span>
                <h2 className="text-xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                  Engineered for Senior Dignity &amp; Rapid Emergency Response
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md">
                Powered by TI IWRL6432 60GHz mmWave sensing, PyTorch fall classification, and
                multi-stage caregiver escalation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              <div className="bg-[#F9FAFB] p-5 sm:p-6 rounded-2xl border border-slate-200/90 space-y-2.5 sm:space-y-3">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 text-[#0E7C55] flex items-center justify-center">
                  <EyeOff className="w-5 h-5" />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  100% Camera-Free Dignity
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Seniors never feel watched. 60GHz radar measures 3D point clouds and micro-Doppler
                  motion safely in bedrooms and bathrooms without optical lenses.
                </p>
              </div>

              <div className="bg-[#F9FAFB] p-5 sm:p-6 rounded-2xl border border-slate-200/90 space-y-2.5 sm:space-y-3">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 text-[#0E7C55] flex items-center justify-center">
                  <Cpu className="w-5 h-5" />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  PyTorch Fall &amp; Gait AI
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Distinguishes high-velocity falls and post-fall immobility from normal sitting or
                  bending, reducing false alarms to 0.07 per resident-day on benchmark splits.
                </p>
              </div>

              <div className="bg-[#F9FAFB] p-5 sm:p-6 rounded-2xl border border-slate-200/90 space-y-2.5 sm:space-y-3">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-red-50 text-[#E5484D] flex items-center justify-center">
                  <Siren className="w-5 h-5" />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Autonomous Offline Edge Safety
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Even during internet outages, the ESP32-S3 gateway continues fall detection
                  locally, triggers household alarms, and syncs buffered events on reconnect.
                </p>
              </div>

              <div className="bg-[#F9FAFB] p-5 sm:p-6 rounded-2xl border border-slate-200/90 space-y-2.5 sm:space-y-3">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 text-[#0E7C55] flex items-center justify-center">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Multi-Stage Caregiver Escalation
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Dispatches instant push deep-links to the EPO Caregiver Mobile App, escalating to
                  primary family members, shift nurses, and emergency services.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Live Resident Telemetry Preview */}
        <section
          id="live-residents"
          className="py-10 sm:py-12 px-3.5 sm:px-8 lg:px-12 bg-[#F4F6F8]/90 border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0E7C55]">
                  Live Household Snapshot
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                  Active Residents &amp; Real-Time Room Status
                </h2>
              </div>
              <a
                href="#auth-portal"
                onClick={() => setAuthTab('signin')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 text-[#0E7C55] border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition-colors w-full sm:w-auto"
              >
                <Lock className="w-3.5 h-3.5" />
                Sign In to Access Live Floor Plan
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {residents.slice(0, 3).map((res) => (
                <div
                  key={res.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs transition-all"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={res.avatar}
                        alt={res.name}
                        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {res.fullName}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                          Age {res.age} • {res.room}
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-[#0E7C55] border border-emerald-200 shrink-0">
                      {res.posture}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-center">
                    <div className="p-2 rounded-xl bg-slate-50">
                      <p className="text-[10px] text-slate-400 font-semibold">Heart Rate</p>
                      <p className="text-xs font-extrabold text-slate-900 flex items-center justify-center gap-1 mt-0.5">
                        <HeartPulse className="w-3.5 h-3.5 text-[#0E7C55]" />
                        {res.heartRate} bpm
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50">
                      <p className="text-[10px] text-slate-400 font-semibold">Respiration</p>
                      <p className="text-xs font-extrabold text-slate-900 flex items-center justify-center gap-1 mt-0.5">
                        <Activity className="w-3.5 h-3.5 text-[#0E7C55]" />
                        {res.respirationRate} rpm
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50">
                      <p className="text-[10px] text-slate-400 font-semibold">Sleep</p>
                      <p className="text-xs font-extrabold text-slate-900 mt-0.5">
                        {res.sleepHours}h
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 4: Dual-Region Care Subscriptions (India INR & EU EUR) */}
        <section
          id="care-plans"
          className="py-10 sm:py-12 px-3.5 sm:px-8 lg:px-12 bg-white border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0E7C55]">
                  Transparent Regional Subscriptions
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                  Care Plans for Families &amp; Assisted Living Facilities
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setRegionPreview('IN')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold text-center cursor-pointer ${
                    regionPreview === 'IN'
                      ? 'bg-[#06281E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🇮🇳 India (INR)
                </button>
                <button
                  type="button"
                  onClick={() => setRegionPreview('EU')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold text-center cursor-pointer ${
                    regionPreview === 'EU'
                      ? 'bg-[#06281E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🇪🇺 EU (EUR)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
              {[
                {
                  name: 'Essential Home Care',
                  inr: '₹499 / month',
                  eur: '€19 / month',
                  desc: 'Single-resident home protection with 2 radar sensors and instant fall alerts.',
                  features: [
                    'Up to 2 TI IWRL6432 Radar Sensors',
                    'Real-Time Fall Detection & Push Alerts',
                    '7-Day Activity & Mobility History',
                    'Caregiver Mobile App Access',
                  ],
                },
                {
                  name: 'Family Care Plus',
                  inr: '₹899 / month',
                  eur: '€39 / month',
                  popular: true,
                  desc: 'Complete multi-room household safety with AI assistant & SMS/Voice escalation.',
                  features: [
                    'Up to 6 TI IWRL6432 Radar Sensors',
                    'Multi-Stage Caregiver SMS & Voice Escalation',
                    'EPO AI Daily Summary & Telemetry Q&A',
                    '30-Day Clinical Mobility & Sleep Analytics',
                  ],
                },
                {
                  name: 'Enterprise Assisted Living',
                  inr: '₹1,499 / month',
                  eur: '€69 / month',
                  desc: 'Multi-resident care homes with nurse station feeds & full compliance logs.',
                  features: [
                    'Unlimited Radar Sensors & Rooms',
                    'Dedicated Nurse Station WebSocket Feed',
                    'Full GDPR Art. 20 / India DPDP Compliance Suite',
                    'Signed OTA Firmware & Priority SLA',
                  ],
                },
              ].map((plan) => (
                <div
                  key={plan.name}
                  className={`p-5 sm:p-6 rounded-2xl sm:rounded-3xl border flex flex-col justify-between ${
                    plan.popular
                      ? 'bg-[#06281E] text-white border-[#06281E] shadow-xl'
                      : 'bg-[#F9FAFB] text-slate-900 border-slate-200'
                  }`}
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-extrabold">{plan.name}</h3>
                      {plan.popular && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-400 text-[#06281E] shrink-0">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-2xl font-extrabold ${
                        plan.popular ? 'text-emerald-300' : 'text-[#0E7C55]'
                      }`}
                    >
                      {regionPreview === 'IN' ? plan.inr : plan.eur}
                    </p>
                    <p
                      className={`text-xs ${
                        plan.popular ? 'text-emerald-100/80' : 'text-slate-500'
                      }`}
                    >
                      {plan.desc}
                    </p>
                    <ul
                      className={`space-y-2 pt-3 border-t ${
                        plan.popular ? 'border-emerald-500/20' : 'border-slate-200'
                      }`}
                    >
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-center gap-2 text-xs">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              plan.popular ? 'text-emerald-400' : 'text-[#0E7C55]'
                            }`}
                          />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href="#auth-portal"
                    onClick={() => setAuthTab('register')}
                    className={`mt-6 w-full py-2.5 px-4 rounded-xl font-bold text-xs text-center transition-colors block ${
                      plan.popular
                        ? 'bg-[#0E7C55] hover:bg-[#0b6444] text-white'
                        : 'bg-white hover:bg-emerald-50 text-[#06281E] border border-slate-200'
                    }`}
                  >
                    Start with {plan.name} →
                  </a>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Enterprise Footer */}
      <footer className="relative z-10 py-6 px-3.5 sm:px-8 lg:px-12 bg-[#06281E] text-emerald-100/80 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-bold text-white">EPO — Intelligent Elderly Care</span>
            <span className="hidden sm:inline">•</span>
            <span className="text-[11px] sm:text-xs">
              Non-Intrusive 60GHz Radar Fall Detection (India &amp; EU)
            </span>
          </div>
          <div className="text-[11px] sm:text-xs text-emerald-200/75">
            GDPR &amp; India DPDP Act 2023 Compliant Architecture
          </div>
        </div>
      </footer>
    </div>
  );
}
export default PreLoginPage;
