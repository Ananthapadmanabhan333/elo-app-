import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutGrid,
  Radio,
  AlertTriangle,
  Siren,
  Users,
  Cpu,
  Sparkles,
  BarChart3,
  HeartHandshake,
  CreditCard,
  Settings,
  Search,
  Bell,
  HelpCircle,
  CheckCircle2,
  Menu,
  X,
  ChevronDown,
  ShieldCheck,
  ArrowRight,
  Globe,
  PhoneCall,
  Database,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { cn } from '@/lib/utils';
import { Button, Modal, ToastContainer } from '@/components/ui/Primitives';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid },
  { to: '/live-monitoring', label: 'Live Monitoring', icon: Radio },
  { to: '/fall-events', label: 'Fall Events', icon: AlertTriangle },
  { to: '/emergency-centre', label: 'Emergency Centre', icon: Siren, badge: true },
  { to: '/residents', label: 'Residents', icon: Users },
  { to: '/devices', label: 'Devices', icon: Cpu },
  { to: '/ai-assistant', label: 'AI Assistant', icon: Sparkles },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/caregivers', label: 'Caregivers', icon: HeartHandshake },
  { to: '/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const DEMO_RBAC_ACCOUNTS = [
  { email: 'anantha.p@epo-health.in', label: 'Household Owner (Anantha)' },
  { email: 'priya.menon@munich-care.eu', label: 'Primary Caregiver (Priya)' },
  { email: 'kavitha.rn@trivandrumhomecare.in', label: 'Secondary Caregiver (Nurse Kavitha)' },
  { email: 'dr.meera@kimshealth.org', label: 'Family Viewer (Dr. Meera)' },
  { email: 'admin@epo-platform.io', label: 'EPO Administrator (Platform Admin)' },
];

export function AppLayout({ onSignOut }: { onSignOut?: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    backendConnected,
    currentUserRole,
    activeEmail,
    initializeBackendSync,
    switchDemoRoleAccount,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    globalSearchOpen,
    setGlobalSearchOpen,
    residents,
    devices,
    fallEvents,
    emergencyAlerts,
    settings,
    households,
    currentHouseholdId,
    setCurrentHousehold,
    simulateLiveEmergency,
    addToast,
  } = useEpoStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bgVideoEnabled, setBgVideoEnabled] = useState(true);
  const [bgVideoVivid, setBgVideoVivid] = useState(false);
  const [bgVideoSceneIdx, setBgVideoSceneIdx] = useState(0);

  const CARE_BG_SCENES = [
    {
      label: 'Living Room Nurse Care',
      src: 'https://assets.mixkit.co/videos/5798/5798-720.mp4',
      poster: 'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?auto=format&fit=crop&w=1920&q=80',
    },
    {
      label: 'Assisted Bedtime Care',
      src: 'https://assets.mixkit.co/videos/5768/5768-720.mp4',
      poster: 'https://images.unsplash.com/photo-1581579438747-1dc8d17bbce4?auto=format&fit=crop&w=1920&q=80',
    },
    {
      label: 'Connected Caregiver App',
      src: 'https://assets.mixkit.co/videos/5790/5790-720.mp4',
      poster: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1920&q=80',
    },
  ];
  const currentCareVideo = CARE_BG_SCENES[bgVideoSceneIdx] ?? CARE_BG_SCENES[0];

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeEmergencyCount = emergencyAlerts.filter((e) => e.status !== 'Resolved').length;
  const currentHousehold = households.find((h) => h.id === currentHouseholdId) ?? households[0];

  // Hydrate from FastAPI + PostgreSQL/SQLite + WebSocket on mount
  useEffect(() => {
    initializeBackendSync();
  }, [initializeBackendSync]);

  // Keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen(!globalSearchOpen);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [globalSearchOpen, setGlobalSearchOpen]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  const filteredResidents = residents.filter(
    (r) =>
      r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.room.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredDevices = devices.filter(
    (d) =>
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.room.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.serialNumber.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredEvents = fallEvents.filter(
    (ev) =>
      ev.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ev.residentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ev.room.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6F8] text-slate-900">
      {/* Desktop & Mobile Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={cn(
          'fixed lg:sticky top-0 left-0 z-40 h-screen w-[252px] bg-[#06281E] text-white flex flex-col justify-between shrink-0 transition-transform duration-200 select-none',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Header */}
        <div className="p-5">
          <div className="flex items-center justify-between">
            <div
              onClick={() => navigate('/')}
              className="flex items-center gap-3 cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-xl bg-[#109868] flex items-center justify-center shadow-inner border border-emerald-400/30 group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-1">
                  <span className="text-xl font-extrabold tracking-tight text-white">EPO</span>
                  <span className="text-[10px] font-bold text-emerald-300 align-top -mt-2">®</span>
                </div>
                <p className="text-[11px] text-emerald-200/80 font-medium -mt-0.5">
                  Intelligent Elderly Care
                </p>
              </div>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Menu */}
          <nav className="mt-6 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13.5px] font-medium transition-all duration-150',
                      isActive
                        ? 'bg-[#0E7C55] text-white font-semibold shadow-sm'
                        : 'text-emerald-100/75 hover:text-white hover:bg-white/8'
                    )
                  }
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && activeEmergencyCount > 0 && (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#E5484D] text-white">
                      {activeEmergencyCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom System Operational Card */}
        <div className="p-4">
          <button
            onClick={() =>
              addToast({
                title: backendConnected
                  ? 'FastAPI Backend & WebSocket Stream Connected'
                  : 'All EPO Cloud & Radar Nodes Operational',
                description:
                  'PostgreSQL/SQLAlchemy relational store, DynamoDB 60GHz IoT telemetry, and Cognito RBAC active.',
                variant: 'success',
              })
            }
            className="w-full text-left p-3.5 rounded-xl bg-[#0B3B2D]/90 hover:bg-[#0E4837] border border-emerald-500/20 flex items-center gap-3 transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">System Operational</p>
              <p className="text-[11px] text-emerald-200/75 truncate">
                {backendConnected ? 'API & WebSockets Live' : 'All services online'}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
        {/* Ambient Elderly Care Background Video Layer */}
        {bgVideoEnabled && (
          <div className="fixed inset-0 lg:left-[252px] z-0 pointer-events-none overflow-hidden select-none">
            <video
              key={currentCareVideo.src}
              src={currentCareVideo.src}
              poster={currentCareVideo.poster}
              autoPlay
              loop
              muted
              playsInline
              className={cn(
                'w-full h-full object-cover transition-opacity duration-500 scale-105',
                bgVideoVivid ? 'opacity-55' : 'opacity-25'
              )}
            />
            <div
              className={cn(
                'absolute inset-0 transition-all duration-500',
                bgVideoVivid
                  ? 'bg-gradient-to-br from-[#06281E]/35 via-[#F4F6F8]/60 to-[#F4F6F8]/75 backdrop-blur-[1px]'
                  : 'bg-gradient-to-br from-[#F4F6F8]/82 via-[#F4F6F8]/86 to-emerald-50/80 backdrop-blur-[2px]'
              )}
            />
          </div>
        )}

        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/88 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Search Bar Trigger */}
            <button
              onClick={() => setGlobalSearchOpen(true)}
              className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#F4F6F8] hover:bg-slate-200/60 border border-slate-200/80 text-slate-500 text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">Search residents, devices, events... (Ctrl+K)</span>
              </span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 bg-white rounded border border-slate-200">
                Ctrl+K
              </kbd>
            </button>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Ambient Care Video Switcher & Vivid Mode Control */}
            <div className="hidden md:flex items-center gap-1 bg-emerald-50/90 border border-emerald-200/80 rounded-xl px-2 py-1">
              <button
                onClick={() => setBgVideoEnabled(!bgVideoEnabled)}
                className={cn(
                  'px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer',
                  bgVideoEnabled
                    ? 'bg-[#0E7C55] text-white'
                    : 'text-slate-600 hover:bg-emerald-100/70'
                )}
                title="Toggle background elderly care video"
              >
                {bgVideoEnabled ? 'Care Video: ON' : 'Care Video: OFF'}
              </button>
              {bgVideoEnabled && (
                <>
                  <button
                    onClick={() => setBgVideoVivid(!bgVideoVivid)}
                    className={cn(
                      'px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer',
                      bgVideoVivid
                        ? 'bg-[#06281E] text-emerald-300'
                        : 'text-[#0E7C55] hover:bg-emerald-100/70'
                    )}
                    title="Increase background video visibility"
                  >
                    {bgVideoVivid ? 'Vivid View' : 'Subtle View'}
                  </button>
                  <button
                    onClick={() => setBgVideoSceneIdx((prev) => (prev + 1) % CARE_BG_SCENES.length)}
                    className="px-2 py-0.5 rounded-lg text-[11px] font-medium text-slate-600 hover:bg-emerald-100/70 cursor-pointer"
                    title="Switch elderly care background video scene"
                  >
                    Scene: {currentCareVideo.label} ↻
                  </button>
                </>
              )}
            </div>

            {/* Quick Emergency Test Button on Desktop */}
            <button
              onClick={() => {
                simulateLiveEmergency();
                navigate('/emergency-centre');
              }}
              className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 hover:bg-red-100 text-[#D9383A] border border-red-200/80 transition-colors cursor-pointer"
              title="Trigger a simulated fall event to test the emergency workflow"
            >
              <Siren className="w-3.5 h-3.5" />
              Simulate Fall Alert
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#E5484D] ring-2 ring-white" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/60">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-red-100 text-red-700">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    <button
                      onClick={markAllNotificationsRead}
                      className="text-xs font-medium text-[#0E7C55] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          markNotificationRead(n.id);
                          setNotifOpen(false);
                          if (n.link) navigate(n.link);
                        }}
                        className={cn(
                          'p-3.5 hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-3',
                          !n.read && 'bg-emerald-50/30'
                        )}
                      >
                        <div
                          className={cn(
                            'w-2 h-2 rounded-full mt-1.5 shrink-0',
                            n.type === 'emergency'
                              ? 'bg-[#E5484D]'
                              : n.type === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-[#0E7C55]'
                          )}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {n.title}
                            </p>
                            <span className="text-[11px] text-slate-400 shrink-0">{n.time}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                            {n.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="p-2.5 border-t border-slate-100 bg-slate-50/60 text-center">
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/emergency-centre');
                      }}
                      className="text-xs font-semibold text-[#0E7C55] hover:underline cursor-pointer"
                    >
                      Open Emergency Centre →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Help Button */}
            <button
              onClick={() => setHelpOpen(true)}
              className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Help & Support"
            >
              <HelpCircle className="w-5 h-5" />
            </button>

            <div className="h-6 w-px bg-slate-200 mx-0.5 hidden sm:block" />

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <img
                  src={settings.profile.avatar}
                  alt={settings.profile.fullName}
                  className="w-9 h-9 rounded-full object-cover border border-slate-200"
                />
                <div className="hidden md:block text-left">
                  <p className="text-xs font-bold text-slate-900 leading-tight">
                    {settings.profile.fullName}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    {settings.profile.roleTitle}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 p-2">
                  <div className="px-3 py-2.5 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-900">{settings.profile.fullName}</p>
                    <p className="text-[11px] text-slate-500">{settings.profile.email}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-[#0E7C55]">
                        <Globe className="w-3 h-3" />
                        {currentHousehold.name} ({currentHousehold.regionCode})
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700">
                        <Database className="w-3 h-3" />
                        Role: {currentUserRole}
                      </span>
                    </div>
                  </div>

                  <div className="py-1 border-b border-slate-100">
                    <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Switch Household (India / EU)
                    </p>
                    {households.map((hh) => (
                      <button
                        key={hh.id}
                        onClick={() => {
                          setCurrentHousehold(hh.id);
                          setProfileOpen(false);
                        }}
                        className={cn(
                          'w-full text-left px-3 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer',
                          hh.id === currentHouseholdId
                            ? 'bg-emerald-50 text-[#0E7C55] font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        )}
                      >
                        <span>{hh.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {hh.regionCode}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* RBAC Role Switcher (Cognito + Local Auth Adapter) */}
                  <div className="py-1 border-b border-slate-100">
                    <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Switch RBAC Session (5 Roles)
                    </p>
                    {DEMO_RBAC_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.email}
                        onClick={() => {
                          switchDemoRoleAccount(acc.email);
                          setProfileOpen(false);
                        }}
                        className={cn(
                          'w-full text-left px-3 py-1.5 rounded-lg text-xs truncate cursor-pointer',
                          activeEmail === acc.email
                            ? 'bg-emerald-50 text-[#0E7C55] font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        )}
                      >
                        {acc.label}
                      </button>
                    ))}
                  </div>

                  <div className="pt-1 space-y-0.5">
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Account &amp; Privacy Settings
                    </button>
                    <a
                      href="http://127.0.0.1:8000/docs"
                      target="_blank"
                      rel="noreferrer"
                      className="block w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-[#0E7C55] hover:bg-emerald-50"
                    >
                      Open Swagger API Docs (/docs) ↗
                    </a>
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        sessionStorage.removeItem('epo_authenticated');
                        if (onSignOut) onSignOut();
                        navigate('/login');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold text-[#E5484D] hover:bg-red-50 cursor-pointer"
                    >
                      Sign Out to Pre-Login Page →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="relative z-10 flex-1 p-4 sm:p-6 lg:p-7 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Global Search Modal (Ctrl+K) */}
      <Modal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        title="Quick Search & Command Palette"
        subtitle="Jump to any resident, radar device, fall incident, or module"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Type 'Grandma', 'FALL-10293', 'EPO Sense #001', or 'Bathroom'..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-[#0E7C55]"
            />
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Residents ({filteredResidents.length})
              </p>
              {filteredResidents.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    setGlobalSearchOpen(false);
                    navigate(`/residents?residentId=${r.id}`);
                  }}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <img src={r.avatar} alt={r.name} className="w-8 h-8 rounded-full object-cover" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{r.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {r.room} • {r.posture} • {r.heartRate} bpm
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Fall Events ({filteredEvents.length})
              </p>
              {filteredEvents.map((ev) => (
                <button
                  key={ev.id}
                  onClick={() => {
                    setGlobalSearchOpen(false);
                    navigate(`/fall-events?eventId=${ev.id}`);
                  }}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 text-left cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0E7C55]">
                      {ev.id} — {ev.residentName} ({ev.room})
                    </p>
                    <p className="text-xs text-slate-500">
                      {ev.timestamp} • Confidence {ev.confidence}% • {ev.status}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Radar Sensors ({filteredDevices.length})
              </p>
              {filteredDevices.map((d) => (
                <button
                  key={d.id}
                  onClick={() => {
                    setGlobalSearchOpen(false);
                    navigate('/devices');
                  }}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 text-left cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {d.name} ({d.room})
                    </p>
                    <p className="text-xs text-slate-500">
                      {d.model} • Signal {d.signalStrength}% • {d.status}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Help & Emergency Protocol Modal */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="EPO® Clinical Care & Emergency Support"
        subtitle="24/7 Technical & Paramedic Escalation Desk (India & European Union)"
      >
        <div className="space-y-4 text-sm text-slate-600">
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <p className="font-bold text-slate-900">Privacy-First 60GHz mmWave Radar</p>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              EPO Sense sensors operate without optical cameras. All posture, respiratory, and fall
              kinematics are computed from non-invasive 4D point-cloud signatures compliant with EU
              GDPR and India DPDP Act 2023.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200">
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <PhoneCall className="w-4 h-4 text-[#0E7C55]" /> India Care Desk (Trivandrum)
              </p>
              <p className="text-xs text-slate-500 mt-1">Emergency Bridge: 108 / +91 471 294 1000</p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200">
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <PhoneCall className="w-4 h-4 text-[#0E7C55]" /> EU Care Desk (Munich)
              </p>
              <p className="text-xs text-slate-500 mt-1">European Emergency Dispatch: 112</p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setHelpOpen(false)}>
              Close
            </Button>
            <Button
              variant="emerald"
              onClick={() => {
                setHelpOpen(false);
                navigate('/ai-assistant');
              }}
            >
              Ask EPO AI Assistant
            </Button>
          </div>
        </div>
      </Modal>

      {/* Global Toast Notifications */}
      <ToastContainer />
    </div>
  );
}
