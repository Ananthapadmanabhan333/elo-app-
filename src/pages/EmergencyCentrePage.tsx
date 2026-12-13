import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Siren,
  ShieldAlert,
  CheckCircle2,
  PhoneCall,
  ArrowUpRight,
  Clock,
  Check,
  AlertTriangle,
  MessageSquare,
  BellRing,
  Radio,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { Button, Card, SeverityBadge, Modal } from '@/components/ui/Primitives';
import { cn } from '@/lib/utils';

export function EmergencyCentrePage() {
  const navigate = useNavigate();
  const {
    emergencyAlerts,
    households,
    caregivers,
    currentHouseholdId,
    simulateLiveEmergency,
    confirmEmergencyAlert,
    acknowledgeEmergencyAlert,
    escalateEmergencyAlert,
    resolveEmergencyAlert,
    addToast,
  } = useEpoStore();

  const [resolveModalAlertId, setResolveModalAlertId] = useState<string | null>(null);
  const [resolutionText, setResolutionText] = useState('');

  const currentHousehold = households.find((h) => h.id === currentHouseholdId) ?? households[0];
  const emergencyNumber = currentHousehold?.emergencyNumber ?? '108 / 112 Emergency Dispatch';
  const regionCode = currentHousehold?.regionCode ?? 'IN';
  const householdName = currentHousehold?.name ?? 'Current Household';
  const stage1Caregiver = caregivers[0]?.name ?? 'Primary Caregiver (Not configured)';
  const stage2Caregivers =
    caregivers.length > 1
      ? caregivers
          .slice(1, 3)
          .map((c) => c.name)
          .join(' & ')
      : 'Secondary Caregivers (Not configured)';
  const activeAlerts = emergencyAlerts.filter((a) => a.status !== 'Resolved');
  const resolvedAlerts = emergencyAlerts.filter((a) => a.status === 'Resolved');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Emergency Centre
            </h1>
            <span
              className={cn(
                'px-2.5 py-0.5 rounded-full text-xs font-bold',
                activeAlerts.length > 0
                  ? 'bg-[#FFEFEF] text-[#D9383A] border border-red-200'
                  : 'bg-emerald-50 text-[#0E7C55] border border-emerald-200'
              )}
            >
              {activeAlerts.length > 0
                ? `${activeAlerts.length} Active Alert(s)`
                : 'All Clear'}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Fall confirmation, caregiver dispatch, multi-tier escalation, and resolution tracking
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() =>
              addToast({
                title: `Emergency Bridge Connected (${emergencyNumber})`,
                description: 'Voice & telemetry link verified with local paramedic dispatch.',
                variant: 'success',
              })
            }
          >
            <PhoneCall className="w-4 h-4 text-[#0E7C55]" />
            Test {regionCode === 'IN' ? '108 India' : '112 EU'} Dispatch Link
          </Button>
          <Button variant="coral" onClick={simulateLiveEmergency}>
            <Siren className="w-4 h-4" />
            Simulate Fall Emergency
          </Button>
        </div>
      </div>

      {/* Multi-Tier Escalation Workflow Banner */}
      <Card className="p-5 bg-gradient-to-r from-[#06281E] to-[#0B3B2D] text-white border-none">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Active Escalation Protocol • {householdName}
            </p>
            <h2 className="text-lg font-extrabold mt-0.5">
              Automated 3-Stage Caregiver &amp; Paramedic Response Pipeline
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-3xl">
            <div className="p-3 rounded-xl bg-white/10 border border-white/15">
              <p className="text-[11px] font-bold text-emerald-300">STAGE 1 (0–45 sec)</p>
              <p className="text-xs font-bold mt-0.5">Primary Caregiver Push + SMS</p>
              <p className="text-[11px] text-emerald-100/75 mt-0.5">{stage1Caregiver}</p>
            </div>
            <div className="p-3 rounded-xl bg-white/10 border border-white/15">
              <p className="text-[11px] font-bold text-amber-300">STAGE 2 (45–120 sec)</p>
              <p className="text-xs font-bold mt-0.5">Secondary Family &amp; Home Nurse</p>
              <p className="text-[11px] text-emerald-100/75 mt-0.5">{stage2Caregivers}</p>
            </div>
            <div className="p-3 rounded-xl bg-white/10 border border-white/15">
              <p className="text-[11px] font-bold text-red-300">STAGE 3 (&gt;120 sec)</p>
              <p className="text-xs font-bold mt-0.5">Emergency Medical Services</p>
              <p className="text-[11px] text-emerald-100/75 mt-0.5">{emergencyNumber}</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Active Emergency Notifications & Confirmation Queue */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[#E5484D]" />
          Active Emergency Queue ({activeAlerts.length})
        </h2>

        {activeAlerts.length === 0 ? (
          <Card className="p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#0E7C55] flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              No Unresolved Emergencies
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              All household radar sensors are operating normally. Click &ldquo;Simulate Fall
              Emergency&rdquo; above to test the live escalation and confirmation workflow.
            </p>
          </Card>
        ) : (
          activeAlerts.map((alert) => (
            <Card
              key={alert.id}
              className={cn(
                'p-5 border-l-4 transition-all',
                alert.severity === 'Critical' || alert.severity === 'High'
                  ? 'border-l-[#E5484D]'
                  : 'border-l-amber-500'
              )}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                <div className="flex items-start gap-4">
                  <img
                    src={alert.residentAvatar}
                    alt={alert.residentName}
                    className="w-12 h-12 rounded-full object-cover border-2 border-red-200 shrink-0"
                  />
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-400">{alert.id}</span>
                      <h3 className="text-base font-extrabold text-slate-900">{alert.title}</h3>
                      <SeverityBadge severity={alert.severity} />
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800">
                        Status: {alert.status}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        Escalation Tier {alert.escalationStage} / 3
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600">{alert.subtitle}</p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Detected: {alert.detectedAt}
                      </span>
                      {alert.acknowledgedBy && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0E7C55]">
                          <Check className="w-3.5 h-3.5" /> Acknowledged by {alert.acknowledgedBy}
                        </span>
                      )}
                    </div>

                    {/* Caregiver Alerts Dispatched List */}
                    <div className="pt-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Caregiver Alert Dispatch Log
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {alert.caregiverAlertsSent.map((ca, idx) => (
                          <div
                            key={idx}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                          >
                            <BellRing className="w-3.5 h-3.5 text-[#0E7C55]" />
                            <span className="font-semibold text-slate-800">{ca.caregiverName}</span>
                            <span className="text-slate-400">•</span>
                            <span className="text-slate-600">{ca.channel}</span>
                            <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-[#0E7C55] font-bold text-[10px]">
                              {ca.deliveryStatus} ({ca.time})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Workflow Buttons */}
                <div className="flex flex-wrap lg:flex-col gap-2 shrink-0 min-w-[200px]">
                  {alert.status === 'Unconfirmed' && (
                    <Button
                      variant="coral"
                      size="sm"
                      onClick={() => confirmEmergencyAlert(alert.id)}
                      className="w-full justify-center"
                    >
                      <AlertTriangle className="w-4 h-4" />
                      Confirm Fall Emergency
                    </Button>
                  )}

                  {alert.status !== 'Acknowledged' && (
                    <Button
                      variant="emerald"
                      size="sm"
                      onClick={() => acknowledgeEmergencyAlert(alert.id)}
                      className="w-full justify-center"
                    >
                      <Check className="w-4 h-4" />
                      Acknowledge Alert
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => escalateEmergencyAlert(alert.id)}
                    className="w-full justify-center"
                  >
                    <ArrowUpRight className="w-4 h-4 text-amber-600" />
                    Escalate to Stage {Math.min(3, alert.escalationStage + 1)}
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setResolveModalAlertId(alert.id)}
                    className="w-full justify-center"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Mark Resolved
                  </Button>

                  {alert.fallEventId && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate(`/fall-events?eventId=${alert.fallEventId}`)}
                      className="w-full justify-center text-xs"
                    >
                      <Radio className="w-3.5 h-3.5" /> View Radar Replay →
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Resolution History Table */}
      <Card className="p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Resolved Emergency &amp; Escalation History ({resolvedAlerts.length})
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                <th className="py-3 px-4">Alert ID</th>
                <th className="py-3 px-4">Incident</th>
                <th className="py-3 px-4">Resident / Room</th>
                <th className="py-3 px-4">Resolved At</th>
                <th className="py-3 px-4">Resolution Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {resolvedAlerts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    No resolved emergency alerts yet.
                  </td>
                </tr>
              ) : (
                resolvedAlerts.map((al) => (
                  <tr key={al.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-bold text-slate-700">{al.id}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{al.title}</td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {al.residentName} • {al.room}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      {al.resolvedAt ?? al.detectedAt}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {al.resolutionNotes ?? 'Verified safe by caregiver.'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Resolution Modal */}
      <Modal
        open={Boolean(resolveModalAlertId)}
        onClose={() => setResolveModalAlertId(null)}
        title={`Resolve Emergency — ${resolveModalAlertId}`}
        subtitle="Record clinical outcome and close active escalation"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Resolution Notes &amp; Resident Condition
            </label>
            <textarea
              rows={3}
              value={resolutionText}
              onChange={(e) => setResolutionText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:outline-none focus:border-[#0E7C55]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResolveModalAlertId(null)}>
              Cancel
            </Button>
            <Button
              variant="emerald"
              onClick={() => {
                if (resolveModalAlertId) {
                  resolveEmergencyAlert(resolveModalAlertId, resolutionText);
                  setResolveModalAlertId(null);
                }
              }}
            >
              Confirm Resolution
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
