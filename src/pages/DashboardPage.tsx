import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  AlertTriangle,
  Cpu,
  HeartPulse,
  Moon,
  ShieldCheck,
  Radio,
  Calendar,
  Home,
  ArrowRight,
  ChevronRight,
  X,
  RefreshCw,
  Footprints,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useEpoStore } from '@/store/useEpoStore';
import {
  DAILY_ACTIVITY_TREND_DATA,
  TODAY_ACTIVITY_DISTRIBUTION,
} from '@/data/mockData';
import {
  Button,
  Card,
  SeverityBadge,
  SignalBars,
} from '@/components/ui/Primitives';

export function DashboardPage() {
  const navigate = useNavigate();
  const {
    residents,
    rooms,
    safetyKnown,
    fallEvents,
    devices,
    dashboardEvents,
    households,
    currentHouseholdId,
    setCurrentHousehold,
    selectedDateLabel,
    setSelectedDateLabel,
    aiSummaryVisible,
    setAiSummaryVisible,
    aiSummaryText,
    regenerateAiSummary,
    settings,
  } = useEpoStore();

  const firstName = settings.profile.fullName?.trim().split(' ')[0] || '';

  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});
  const [heroVideoIdx, setHeroVideoIdx] = useState(0);

  const HERO_CARE_VIDEOS = [
    {
      title: 'Elder Care Nurse & Living Room Safety',
      subtitle: '60GHz mmWave Ambient Safety • 100% Camera-Free Privacy',
      url: 'https://assets.mixkit.co/videos/5798/5798-720.mp4',
      poster: 'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?auto=format&fit=crop&w=1600&q=80',
    },
    {
      title: 'Assisted Bedtime & Fall Prevention',
      subtitle: 'Real-Time Posture, Bed-Exit & Immobility Tracking',
      url: 'https://assets.mixkit.co/videos/5768/5768-720.mp4',
      poster: 'https://images.unsplash.com/photo-1581579438747-1dc8d17bbce4?auto=format&fit=crop&w=1600&q=80',
    },
    {
      title: 'Connected Family & Caregiver Check-In',
      subtitle: 'Instant Mobile Alerts, Vitals & Grounded AI Insights',
      url: 'https://assets.mixkit.co/videos/5790/5790-720.mp4',
      poster: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1600&q=80',
    },
  ];
  const activeHeroVideo = HERO_CARE_VIDEOS[heroVideoIdx] ?? HERO_CARE_VIDEOS[0];

  const toggleSeries = (key: string) => {
    setHiddenSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const onlineDevices = devices.filter((d) => d.status === 'Online');
  const activeEmergencies = fallEvents.filter(f => f.status === 'Active Emergency' || f.status === 'Acknowledged');
  const physical = rooms.filter(r => r.state && !r.simulated);
  const hasFall = physical.some(r => r.fall && r.state !== 'Offline');
  const safety = hasFall ? 'Fall detected' : safetyKnown ? 'All clear' : '—';
  const avgHeartRate =
    residents.some(r => r.heartRate > 0)
      ? Math.round(residents.reduce((acc, r) => acc + r.heartRate, 0) / residents.length)
      : null;
  const avgSleep =
    residents.some(r => r.sleepHours > 0)
      ? (residents.reduce((acc, r) => acc + r.sleepHours, 0) / residents.length).toFixed(1)
      : null;

  return (
    <div className="space-y-6">
      {/* Ambient Elderly Care Video Hero Banner + Greeting & Top Controls */}
      <div className="relative rounded-2xl overflow-hidden border border-emerald-900/20 shadow-md min-h-[190px] flex flex-col justify-between p-5 sm:p-7 text-white">
        <video
          key={activeHeroVideo.url}
          src={activeHeroVideo.url}
          poster={activeHeroVideo.poster}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover object-center scale-102"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#06281E]/90 via-[#06281E]/72 to-[#06281E]/45" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex flex-wrap items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] sm:text-xs font-semibold mb-2.5 backdrop-blur-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="truncate">{activeHeroVideo.title}</span>
              <span className="hidden sm:inline">— {activeHeroVideo.subtitle}</span>
            </div>
            <h1 className="text-xl sm:text-[28px] font-extrabold text-white tracking-tight flex items-center gap-2 drop-shadow-xs">
              Welcome{firstName ? `, ${firstName}` : ''} <span className="text-xl sm:text-2xl">👋</span>
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-0.5 max-w-xl">
              Here&apos;s your household safety overview for today — powered by non-intrusive 60GHz radar care monitoring.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
            {/* Date Selector */}
            <div className="relative inline-flex items-center w-full sm:w-auto">
              <Calendar className="w-4 h-4 text-slate-600 absolute left-3 pointer-events-none" />
              <select
                value={selectedDateLabel}
                onChange={(e) => setSelectedDateLabel(e.target.value)}
                className="w-full sm:w-auto pl-9 pr-8 py-2 text-xs sm:text-sm font-medium bg-white/95 backdrop-blur-xs border border-white/40 rounded-xl text-slate-800 shadow-sm hover:bg-white focus:outline-none focus:border-[#0E7C55] cursor-pointer"
              >
                <option value="Today">Today</option>
                <option value="Yesterday">Yesterday</option>
                <option value="Last 7 Days">Last 7 Days</option>
              </select>
            </div>

            {/* Household Selector */}
            {households.length > 0 && (
              <div className="relative inline-flex items-center w-full sm:w-auto">
                <Home className="w-4 h-4 text-slate-600 absolute left-3 pointer-events-none" />
                <select
                  value={currentHouseholdId}
                  onChange={(e) => setCurrentHousehold(e.target.value)}
                  className="w-full sm:w-auto pl-9 pr-8 py-2 text-xs sm:text-sm font-medium bg-white/95 backdrop-blur-xs border border-white/40 rounded-xl text-slate-800 shadow-sm hover:bg-white focus:outline-none focus:border-[#0E7C55] cursor-pointer"
                >
                  {households.map((hh) => (
                    <option key={hh.id} value={hh.id}>
                      {hh.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Live Monitoring Primary CTA */}
            <Button
              variant="emerald"
              onClick={() => navigate('/live-monitoring')}
              className="w-full sm:w-auto justify-center shadow-sm border border-emerald-400/30"
            >
              <Radio className="w-4 h-4" />
              Live Monitoring
            </Button>
          </div>
        </div>

        {/* Video Scene Selector Pills at Bottom of Hero Banner */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-4 sm:mt-5 pt-3 border-t border-white/15">
          <span className="text-[11px] font-medium text-emerald-100/80">
            Ambient Elderly Care Video Stream (Live Background):
          </span>
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
            {HERO_CARE_VIDEOS.map((vid, idx) => (
              <button
                key={vid.url}
                onClick={() => setHeroVideoIdx(idx)}
                className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold text-left sm:text-center transition-all truncate cursor-pointer ${
                  heroVideoIdx === idx
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'bg-white/15 text-emerald-100 hover:bg-white/25'
                }`}
              >
                {idx + 1}. {vid.title}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 6 KPI Stat Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* 1. Residents */}
        <Card
          onClick={() => navigate('/residents')}
          className="p-4 hover:border-emerald-300 transition-all cursor-pointer"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center text-[#0E7C55] shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">
                {residents.length}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-1">Residents</p>
              <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-[#0E7C55]">
                {residents.length === 0 ? 'None added' : 'Monitored'}
              </span>
            </div>
          </div>
        </Card>

        {/* 2. Fall Event */}
        <Card
          onClick={() => navigate('/fall-events')}
          className="p-4 hover:border-red-300 transition-all cursor-pointer"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#FFEFEF] flex items-center justify-center text-[#E5484D] shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">
                {fallEvents.length}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-1">Fall Events</p>
              <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-slate-500">
                {activeEmergencies.length > 0 ? `${activeEmergencies.length} active` : 'No active alerts'}
              </span>
            </div>
          </div>
        </Card>

        {/* 3. Devices */}
        <Card
          onClick={() => navigate('/devices')}
          className="p-4 hover:border-emerald-300 transition-all cursor-pointer"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center text-[#0E7C55] shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">
                {devices.length}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-1">Devices</p>
              <span className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-[#0E7C55]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    onlineDevices.length > 0 ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                />
                {devices.length === 0
                  ? 'No devices'
                  : onlineDevices.length === devices.length
                  ? 'All online'
                  : `${onlineDevices.length} online`}
              </span>
            </div>
          </div>
        </Card>

        {/* 4. Avg. Heart Rate */}
        <Card
          onClick={() => navigate('/residents')}
          className="p-4 hover:border-emerald-300 transition-all cursor-pointer"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center text-[#0E7C55] shrink-0">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">
                {avgHeartRate !== null ? (
                  <>
                    {avgHeartRate} <span className="text-base font-bold">bpm</span>
                  </>
                ) : (
                  '--'
                )}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-1">Avg. Heart Rate</p>
              <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                {avgHeartRate !== null ? 'Normal' : 'No data'}
              </span>
            </div>
          </div>
        </Card>

        {/* 5. Avg. Sleep */}
        <Card
          onClick={() => navigate('/analytics')}
          className="p-4 hover:border-purple-300 transition-all cursor-pointer"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600 shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">
                {avgSleep !== null ? (
                  <>
                    {avgSleep} <span className="text-base font-bold">hrs</span>
                  </>
                ) : (
                  '--'
                )}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-1">Avg. Sleep</p>
              <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-slate-500">
                {avgSleep !== null ? 'Tracked' : 'No data'}
              </span>
            </div>
          </div>
        </Card>

        {/* 6. Safety Status */}
        <Card
          onClick={() => navigate('/emergency-centre')}
          className={
            activeEmergencies.length === 0
              ? 'p-4 bg-[#EBF8F2] border-emerald-200/90 hover:border-emerald-400 transition-all cursor-pointer'
              : 'p-4 bg-[#FFEFEF] border-red-300 hover:border-red-400 transition-all cursor-pointer'
          }
        >
          <div className="flex items-start gap-3">
            <div
              className={
                activeEmergencies.length === 0
                  ? 'w-11 h-11 rounded-xl bg-emerald-500/15 flex items-center justify-center text-[#0E7C55] shrink-0'
                  : 'w-11 h-11 rounded-xl bg-red-500/15 flex items-center justify-center text-red-600 shrink-0'
              }
            >
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-600">Safety Status</p>
              <p
                className={
                  activeEmergencies.length === 0
                    ? 'text-lg font-extrabold text-[#0E7C55] leading-tight mt-0.5'
                    : 'text-lg font-extrabold text-red-600 leading-tight mt-0.5'
                }
              >
                {activeEmergencies.length === 0 ? safety : `${activeEmergencies.length} Emergency`}
              </p>
              <p
                className={
                  activeEmergencies.length === 0
                    ? 'text-[11px] font-medium text-[#0E7C55]/90 mt-1'
                    : 'text-[11px] font-medium text-red-700 mt-1'
                }
              >
                {activeEmergencies.length === 0
                  ? safetyKnown ? 'No active emergencies' : 'No data'
                  : 'Tap to respond immediately'}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Middle Row: Daily Activity Trend (5) + Recent Events (4) + Residents Status (3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily Activity Trend */}
        <Card className="p-5 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-bold text-slate-900">Daily Activity Trend</h2>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {[
                  { key: 'Walking', color: '#10855B' },
                  { key: 'Sitting', color: '#2563EB' },
                  { key: 'Lying', color: '#8B5CF6' },
                  { key: 'Inactivity', color: '#94A3B8' },
                ].map((s) => (
                  <button
                    key={s.key}
                    onClick={() => toggleSeries(s.key)}
                    className={`inline-flex items-center gap-1.5 font-medium cursor-pointer transition-opacity ${
                      hiddenSeries[s.key] ? 'opacity-35 line-through' : 'opacity-100'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="text-slate-600">{s.key}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="h-[220px] w-full mt-2">
              {DAILY_ACTIVITY_TREND_DATA.length === 0 ? (
                <div className="h-full rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center text-center p-4">
                  <p className="text-sm font-semibold text-slate-700">No telemetry trend yet</p>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Connect radar sensors and add residents to view live hourly activity trends.
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={DAILY_ACTIVITY_TREND_DATA}
                    margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="walkGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10855B" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#10855B" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="sitGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.16} />
                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="lieGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.14} />
                        <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                    <XAxis
                      dataKey="time"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      interval={2}
                    />
                    <YAxis
                      tickFormatter={(v) => `${v}%`}
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#06281E',
                        border: 'none',
                        borderRadius: '12px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                    {!hiddenSeries.Walking && (
                      <Area
                        type="monotone"
                        dataKey="Walking"
                        stroke="#10855B"
                        strokeWidth={2.2}
                        fill="url(#walkGrad)"
                      />
                    )}
                    {!hiddenSeries.Sitting && (
                      <Area
                        type="monotone"
                        dataKey="Sitting"
                        stroke="#2563EB"
                        strokeWidth={2}
                        fill="url(#sitGrad)"
                      />
                    )}
                    {!hiddenSeries.Lying && (
                      <Area
                        type="monotone"
                        dataKey="Lying"
                        stroke="#8B5CF6"
                        strokeWidth={2}
                        fill="url(#lieGrad)"
                      />
                    )}
                    {!hiddenSeries.Inactivity && (
                      <Area
                        type="monotone"
                        dataKey="Inactivity"
                        stroke="#94A3B8"
                        strokeWidth={1.8}
                        fill="none"
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </Card>

        {/* Recent Events */}
        <Card className="p-5 lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Recent Events</h2>
              <button
                onClick={() => navigate('/fall-events')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C55] hover:underline cursor-pointer"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {dashboardEvents.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-center">
                  <p className="text-sm font-semibold text-slate-700">No recent events</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Fall alerts and activity transitions will appear here once sensors are active.
                  </p>
                </div>
              ) : (
                dashboardEvents.slice(0, 3).map((ev) => {
                  const isHigh = ev.severity === 'High';
                  const isMed = ev.severity === 'Medium';
                  return (
                    <div
                      key={ev.id}
                      onClick={() =>
                        ev.linkedFallEventId
                          ? navigate(`/fall-events?eventId=${ev.linkedFallEventId}`)
                          : navigate('/fall-events')
                      }
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/70 transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isHigh
                              ? 'bg-[#FFEFEF] text-[#E5484D]'
                              : isMed
                              ? 'bg-amber-50 text-amber-600'
                              : 'bg-emerald-50 text-[#0E7C55]'
                          }`}
                        >
                          {isHigh ? (
                            <AlertTriangle className="w-4 h-4" />
                          ) : isMed ? (
                            <Footprints className="w-4 h-4" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{ev.title}</p>
                          <p className="text-xs text-slate-500 truncate">{ev.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <SeverityBadge severity={ev.severity} />
                        <span className="text-xs font-medium text-slate-500 w-10 text-right">
                          {ev.time}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </Card>

        {/* Residents Status */}
        <Card className="p-5 lg:col-span-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Residents Status</h2>
            </div>

            <div className="space-y-3.5">
              {residents.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-center space-y-2.5">
                  <p className="text-sm font-semibold text-slate-700">No residents yet</p>
                  <p className="text-xs text-slate-500">
                    Add your first household resident to monitor live posture and vitals.
                  </p>
                  <Button variant="emerald" size="sm" onClick={() => navigate('/residents')}>
                    Add Resident
                  </Button>
                </div>
              ) : (
                residents.map((res) => (
                  <div
                    key={res.id}
                    onClick={() => navigate(`/residents?residentId=${res.id}`)}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-emerald-200 hover:bg-slate-50/60 transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={res.avatar}
                        alt={res.name}
                        className="w-12 h-12 rounded-full object-cover border border-slate-200"
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-900">{res.name}</p>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                          <span>Age {res.age}</span>
                          <span>•</span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              res.posture === 'Walking'
                                ? 'text-[#0E7C55]'
                                : res.posture === 'Sitting'
                                ? 'text-blue-600'
                                : 'text-amber-600'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                res.posture === 'Walking'
                                  ? 'bg-[#0E7C55]'
                                  : res.posture === 'Sitting'
                                  ? 'bg-blue-600'
                                  : 'bg-amber-500'
                              }`}
                            />
                            {res.posture}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="w-7 h-7 rounded-full border border-slate-200 flex items-center justify-center text-slate-400">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Bottom Row: Device Health (4) + Activity Distribution (4) + EPO AI Summary (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Device Health */}
        <Card className="p-5 lg:col-span-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Device Health</h2>
            <button
              onClick={() => navigate('/devices')}
              className="text-xs font-semibold text-[#0E7C55] hover:underline cursor-pointer"
            >
              Manage →
            </button>
          </div>

          <div className="space-y-3">
            {devices.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-center space-y-2.5">
                <p className="text-sm font-semibold text-slate-700">No devices paired</p>
                <p className="text-xs text-slate-500">
                  Register an EPO Sense 60GHz radar sensor to view signal and health diagnostics.
                </p>
                <Button variant="emerald" size="sm" onClick={() => navigate('/devices')}>
                  Pair Device
                </Button>
              </div>
            ) : (
              devices.slice(0, 4).map((dev) => (
                <div
                  key={dev.id}
                  onClick={() => navigate('/devices')}
                  className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50/40 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                      <div className="w-4 h-4 rounded-xs bg-[#06281E]" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">{dev.name}</p>
                      <p className="text-xs text-slate-500">
                        {dev.room === 'Bedroom 1' ? 'Bedroom' : dev.room}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        dev.status === 'Online'
                          ? 'bg-emerald-50 text-[#0E7C55] border border-emerald-200/60'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          dev.status === 'Online' ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {dev.status}
                    </span>
                    <SignalBars strength={dev.signalStrength} />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Activity Distribution (Today) */}
        <Card className="p-5 lg:col-span-4">
          <h2 className="text-base font-bold text-slate-900 mb-3">Activity Distribution (Today)</h2>
          {TODAY_ACTIVITY_DISTRIBUTION.length === 0 ? (
            <div className="h-36 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center text-center p-4">
              <p className="text-sm font-semibold text-slate-700">No activity distribution yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Posture breakdowns will populate automatically from live radar streams.
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <div className="relative w-36 h-36 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={TODAY_ACTIVITY_DISTRIBUTION}
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={62}
                      paddingAngle={2}
                      dataKey="value"
                      stroke="none"
                    >
                      {TODAY_ACTIVITY_DISTRIBUTION.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-base font-extrabold text-slate-900 leading-none">
                    0 hrs
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 mt-0.5">Active Time</span>
                </div>
              </div>

              <div className="flex-1 space-y-2">
                {TODAY_ACTIVITY_DISTRIBUTION.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-600">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-bold text-slate-800">{item.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* EPO AI Summary */}
        <Card className="p-5 lg:col-span-4 bg-[#EBF8F2] border-emerald-200/80 flex flex-col justify-between">
          {aiSummaryVisible ? (
            <>
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#0E7C55] text-white flex items-center justify-center shadow-2xs">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <h2 className="text-base font-bold text-slate-900">EPO AI Summary</h2>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={regenerateAiSummary}
                      title="Regenerate AI Summary"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-emerald-200/50 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setAiSummaryVisible(false)}
                      title="Dismiss summary"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-emerald-200/50 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed mt-3.5">{aiSummaryText}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-emerald-200/70 flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#0E7C55]">
                  Updated via 60GHz radar telemetry
                </span>
                <button
                  onClick={() => navigate('/ai-assistant')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0E7C55] hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Ask EPO AI →
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full py-6 text-center">
              <p className="text-xs font-medium text-slate-600 mb-3">
                Daily AI Summary card is hidden.
              </p>
              <Button variant="emerald" size="sm" onClick={regenerateAiSummary}>
                Restore EPO AI Summary
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
