import React, { useState, useEffect } from 'react';
import {
  User,
  Home,
  Lock,
  EyeOff,
  Bell,
  Globe,
  Save,
  ShieldCheck,
  CheckCircle2,
  Download,
  FileSearch,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { apiFetch } from '@/lib/apiClient';
import { Button, Card } from '@/components/ui/Primitives';
import { cn } from '@/lib/utils';

type SettingsTab =
  | 'profile'
  | 'household'
  | 'security'
  | 'privacy'
  | 'notifications'
  | 'localization';

export function SettingsPage() {
  const {
    settings,
    updateSettings,
    households,
    currentHouseholdId,
    setCurrentHousehold,
    updateHouseholdDetails,
    addToast,
  } = useEpoStore();

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [profileForm, setProfileForm] = useState(settings.profile);
  const currentHousehold =
    households.find((h) => h.id === currentHouseholdId) ?? households[0];
  const [householdAddress, setHouseholdAddress] = useState(currentHousehold?.address ?? '');
  const [emergencyNum, setEmergencyNum] = useState(currentHousehold?.emergencyNumber ?? '');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  useEffect(() => {
    setProfileForm(settings.profile);
  }, [settings.profile]);

  useEffect(() => {
    setHouseholdAddress(currentHousehold?.address ?? '');
    setEmergencyNum(currentHousehold?.emergencyNumber ?? '');
  }, [currentHousehold?.id, currentHousehold?.address, currentHousehold?.emergencyNumber]);

  useEffect(() => {
    if ((activeTab === 'security' || activeTab === 'privacy') && currentHouseholdId) {
      apiFetch(`/audit-logs?household_id=${encodeURIComponent(currentHouseholdId)}`)
        .then((res) => {
          if (res?.items) setAuditLogs(res.items);
        })
        .catch(() => {});
    }
  }, [activeTab, currentHouseholdId]);

  const handleGdprDataExport = async () => {
    try {
      const bundle = await apiFetch(
        `/privacy/data-export?household_id=${encodeURIComponent(currentHouseholdId)}`
      );
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `EPO_GDPR_DPDP_Export_${currentHouseholdId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addToast({
        title: 'GDPR / India DPDP Data Bundle Exported',
        description: `Downloaded portable JSON archive for ${currentHousehold?.name ?? 'your household'}.`,
        variant: 'success',
      });
    } catch (err: any) {
      addToast({
        title: 'Data Export Restricted',
        description: err.message || 'Insufficient role permissions.',
        variant: 'danger',
      });
    }
  };

  const TABS: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'household', label: 'Household', icon: Home },
    { id: 'security', label: 'Security & Audit Logs', icon: Lock },
    { id: 'privacy', label: 'Privacy (GDPR / DPDP)', icon: EyeOff },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'localization', label: 'Language & Timezone', icon: Globe },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage your profile, household emergency configuration, security, privacy, and regional
          localization
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Settings Sub-navigation (3 cols) */}
        <Card className="p-2.5 lg:col-span-3 space-y-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                  active
                    ? 'bg-[#0E7C55] text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </Card>

        {/* Right Tab Content (9 cols) */}
        <Card className="p-6 lg:col-span-9">
          {activeTab === 'profile' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Owner Profile</h2>
                <p className="text-xs text-slate-500">
                  Primary household administrator and emergency escalation authority
                </p>
              </div>

              <div className="flex items-center gap-4">
                {profileForm.avatar ? (
                  <img
                    src={profileForm.avatar}
                    alt={profileForm.fullName || 'Owner'}
                    className="w-16 h-16 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-[#06281E] text-emerald-300 font-bold text-lg flex items-center justify-center border border-emerald-500/30">
                    {(profileForm.fullName || profileForm.email || 'EP')
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase())
                      .join('')}
                  </div>
                )}
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {profileForm.fullName || 'Account Owner'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {profileForm.roleTitle || 'Household Owner'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={profileForm.fullName}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, fullName: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Role Title</label>
                  <input
                    type="text"
                    value={profileForm.roleTitle}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, roleTitle: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Primary Emergency Mobile
                  </label>
                  <input
                    type="text"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="pt-2">
                <Button
                  variant="emerald"
                  onClick={() => updateSettings('profile', profileForm)}
                >
                  <Save className="w-4 h-4" /> Save Profile Changes
                </Button>
              </div>
            </div>
          )}

          {activeTab === 'household' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Household &amp; Emergency Dispatch Configuration
                </h2>
                <p className="text-xs text-slate-500">
                  Configure physical residence address for ambulance routing (India 108 / EU 112)
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Active Household
                  </label>
                  <select
                    value={currentHouseholdId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setCurrentHousehold(nextId);
                      const found = households.find((h) => h.id === nextId);
                      if (found) {
                        setHouseholdAddress(found.address);
                        setEmergencyNum(found.emergencyNumber);
                      }
                    }}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  >
                    {households.map((hh) => (
                      <option key={hh.id} value={hh.id}>
                        {hh.name} ({hh.country})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Emergency Medical Dispatch Number
                  </label>
                  <input
                    type="text"
                    value={emergencyNum}
                    onChange={(e) => setEmergencyNum(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Physical Street Address (Shared with Paramedics on Stage 3 Escalation)
                </label>
                <textarea
                  rows={2}
                  value={householdAddress}
                  onChange={(e) => setHouseholdAddress(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <Button
                variant="emerald"
                onClick={() =>
                  updateHouseholdDetails(currentHouseholdId, {
                    address: householdAddress,
                    emergencyNumber: emergencyNum,
                  })
                }
              >
                <Save className="w-4 h-4" /> Save Household Settings
              </Button>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Enterprise Security, Cognito RBAC &amp; Encrypted Audit Trail
                </h2>
                <p className="text-xs text-slate-500">
                  Protect household telemetry with multi-factor authentication and immutable audit
                  logs
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Two-Factor Authentication (2FA)
                    </p>
                    <p className="text-xs text-slate-500">
                      Require OTP verification via authenticator app or SMS when signing in
                    </p>
                  </div>
                  <Button
                    variant={settings.security.twoFactorEnabled ? 'emerald' : 'outline'}
                    size="sm"
                    onClick={() =>
                      updateSettings('security', {
                        twoFactorEnabled: !settings.security.twoFactorEnabled,
                      })
                    }
                  >
                    {settings.security.twoFactorEnabled ? 'Enabled' : 'Enable'}
                  </Button>
                </div>

                <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Biometric Passkey Login</p>
                    <p className="text-xs text-slate-500">
                      Allow WebAuthn / TouchID / Windows Hello for rapid emergency acknowledgement
                    </p>
                  </div>
                  <Button
                    variant={settings.security.biometricLogin ? 'emerald' : 'outline'}
                    size="sm"
                    onClick={() =>
                      updateSettings('security', {
                        biometricLogin: !settings.security.biometricLogin,
                      })
                    }
                  >
                    {settings.security.biometricLogin ? 'Active' : 'Activate'}
                  </Button>
                </div>
              </div>

              {/* Backend Audit Logs Table */}
              <div className="pt-3 border-t border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2.5">
                  <FileSearch className="w-3.5 h-3.5 text-[#0E7C55]" /> Recent Security &amp;
                  Clinical Audit Logs ({auditLogs.length})
                </h3>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {auditLogs.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">
                      Audit log stream connected. Perform actions to view real-time entries.
                    </p>
                  ) : (
                    auditLogs.slice(0, 8).map((log) => (
                      <div key={log.id} className="p-3 text-xs flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-900">{log.action}</span>
                          <span className="text-slate-500 ml-2">
                            ({log.resourceType}: {log.resourceId}) by {log.actorEmail}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {log.createdAt?.slice(11, 19) || 'Logged'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Privacy &amp; Regulatory Compliance (EU GDPR &amp; India DPDP Act)
                </h2>
                <p className="text-xs text-slate-500">
                  Camera-free 60GHz radar guarantees dignity in bedrooms and bathrooms
                </p>
              </div>

              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#0E7C55] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <p className="font-bold text-slate-900">
                    Hardware-Enforced Optical Privacy Guarantee
                  </p>
                  EPO Sense sensors contain zero optical lenses or CMOS image sensors. Only 3D
                  millimeter-wave coordinate vectors are transmitted.
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Strict 4D Point-Cloud Only Mode
                    </p>
                    <p className="text-xs text-slate-500">
                      Store only skeletal vector coordinates for fall replay clips
                    </p>
                  </div>
                  <Button
                    variant={settings.privacy.pointCloudOnlyMode ? 'emerald' : 'outline'}
                    size="sm"
                    onClick={() =>
                      updateSettings('privacy', {
                        pointCloudOnlyMode: !settings.privacy.pointCloudOnlyMode,
                      })
                    }
                  >
                    {settings.privacy.pointCloudOnlyMode ? 'Enabled' : 'Disabled'}
                  </Button>
                </div>

                <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Telemetry Retention Window (Days)
                    </p>
                    <p className="text-xs text-slate-500">
                      Auto-purge historical activity logs older than the selected period
                    </p>
                  </div>
                  <select
                    value={settings.privacy.retentionDays}
                    onChange={(e) =>
                      updateSettings('privacy', { retentionDays: Number(e.target.value) })
                    }
                    className="px-3 py-1.5 text-xs font-bold border border-slate-200 rounded-xl"
                  >
                    <option value={30}>30 Days</option>
                    <option value={90}>90 Days</option>
                    <option value={365}>365 Days (Clinical)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      GDPR Art. 20 &amp; India DPDP Data Portability Export
                    </p>
                    <p className="text-xs text-slate-500">
                      Download machine-readable JSON bundle of all household &amp; resident records
                    </p>
                  </div>
                  <Button variant="emerald" size="sm" onClick={handleGdprDataExport}>
                    <Download className="w-4 h-4" /> Export Data Bundle
                  </Button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Alert Thresholds &amp; Escalation Timing
                </h2>
                <p className="text-xs text-slate-500">
                  Fine-tune when caregivers receive push, SMS, and automated voice calls
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Voice Call Escalation Delay (Seconds)
                  </label>
                  <select
                    value={settings.notifications.voiceCallEscalationDelaySec}
                    onChange={(e) =>
                      updateSettings('notifications', {
                        voiceCallEscalationDelaySec: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl mt-1"
                  >
                    <option value={15}>15 seconds (Immediate)</option>
                    <option value={45}>45 seconds (Recommended)</option>
                    <option value={90}>90 seconds</option>
                  </select>
                </div>

                <div className="p-4 rounded-xl border border-slate-200">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Daytime Prolonged Inactivity Warning
                  </label>
                  <select
                    value={settings.notifications.inactivityThresholdMinutes}
                    onChange={(e) =>
                      updateSettings('notifications', {
                        inactivityThresholdMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl mt-1"
                  >
                    <option value={30}>30 minutes</option>
                    <option value={40}>40 minutes (Default)</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'localization' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Language, Timezone &amp; Regional Format (India &amp; EU)
                </h2>
                <p className="text-xs text-slate-500">
                  Localize interface language, timestamps, and billing currency
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Interface &amp; Voice Alert Language
                  </label>
                  <select
                    value={settings.localization.language}
                    onChange={(e) =>
                      updateSettings('localization', { language: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  >
                    <option value="English (India)">English (India)</option>
                    <option value="English (EU)">English (European Union)</option>
                    <option value="Deutsch (DE)">Deutsch (Germany / Austria)</option>
                    <option value="Français (FR)">Français (France / Belgium)</option>
                    <option value="Malayalam (മലയാളം)">Malayalam (മലയാളം — Kerala)</option>
                    <option value="Hindi (हिन्दी)">Hindi (हिन्दी)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Household Timezone
                  </label>
                  <select
                    value={settings.localization.timezone}
                    onChange={(e) =>
                      updateSettings('localization', { timezone: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  >
                    <option value="Asia/Kolkata (IST, UTC+05:30)">
                      Asia/Kolkata (IST, UTC+05:30)
                    </option>
                    <option value="Europe/Berlin (CET, UTC+01:00)">
                      Europe/Berlin (CET, UTC+01:00)
                    </option>
                    <option value="Europe/Paris (CET, UTC+01:00)">
                      Europe/Paris (CET, UTC+01:00)
                    </option>
                    <option value="Europe/Dublin (GMT, UTC+00:00)">
                      Europe/Dublin (GMT, UTC+00:00)
                    </option>
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-[#0E7C55]" />
                  <span>
                    Active Locale: {settings.localization.language} •{' '}
                    {settings.localization.timezone}
                  </span>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
