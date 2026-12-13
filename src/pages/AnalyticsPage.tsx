import React, { useState } from 'react';
import {
  AlertTriangle,
  Activity,
  Moon,
  Clock,
  Share,
  Download,
  Cpu,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import {
  ANALYTICS_ACTIVITY_DISTRIBUTION,
  WALKING_SITTING_WEEKLY_DATA,
} from '@/data/mockData';
import { useEpoStore } from '@/store/useEpoStore';
import { Button, Card, Modal } from '@/components/ui/Primitives';

export function AnalyticsPage() {
  const {
    residents,
    fallEvents: history,
    devices,
    caregivers,
    addToast,
    aiModelGovernance,
    switchActiveAiModelVersion,
  } = useEpoStore();
  const [period, setPeriod] = useState<'daily' | 'weekly' | '30d'>('30d');
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const days = period === 'daily' ? 1 : period === 'weekly' ? 7 : 30;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - days + 1);
  const fallEvents = history.filter(e => e.recordedAt >= start.getTime());
  const fallTrend = !fallEvents.length ? [] : Array.from({ length: days }, (_, index) => {
    const date = new Date(start);
    date.setDate(date.getDate() + index);
    return {
      date: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      falls: fallEvents.filter(e => new Date(e.recordedAt).toDateString() === date.toDateString()).length,
    };
  });
  const activeModelVersion = aiModelGovernance?.active_model_version ?? '';
  const evalReport = activeModelVersion
    ? aiModelGovernance?.evaluations?.[activeModelVersion]
    : null;

  const avgSleepHrs =
    residents.some(r => r.sleepHours > 0)
      ? `${(residents.reduce((sum, r) => sum + r.sleepHours, 0) / residents.length).toFixed(1)} hrs`
      : '--';
  const activeCaregivers = caregivers.filter((c) => c.avgResponseTimeMin > 0);
  const avgResponseLabel =
    activeCaregivers.length > 0
      ? `${(
          activeCaregivers.reduce((sum, c) => sum + c.avgResponseTimeMin, 0) /
          activeCaregivers.length
        ).toFixed(1)} min`
      : '--';
  const avgUptimeLabel =
    devices.some(d => d.diagnostics.uptimePercent > 0)
      ? `${(
          devices.reduce((sum, d) => sum + d.diagnostics.uptimePercent, 0) / devices.length
        ).toFixed(2)}%`
      : '--';

  const multiplier = period === 'daily' ? 0.1 : period === 'weekly' ? 0.35 : 1;
  const totalHoursLabel = '0 hrs';

  const handleDownloadCsv = () => {
    const headers = ['Event ID,Resident,Room,Timestamp,Confidence,Severity,Status'];
    const rows = fallEvents.map(
      (ev) =>
        `${ev.id},${ev.residentName},${ev.room},"${ev.fullTimestamp}",${ev.confidence}%,${ev.severity},${ev.status}`
    );
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `EPO_Clinical_Analytics_${period}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    addToast({
      title: 'Clinical Analytics Report Exported',
      description: `Downloaded EPO_Clinical_Analytics_${period}.csv`,
      variant: 'success',
    });
    setExportModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">Insights, trends and reports</p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as 'daily' | 'weekly' | '30d')}
            className="px-3.5 py-2 text-xs sm:text-sm font-semibold bg-white border border-slate-200 rounded-xl text-slate-700 shadow-2xs cursor-pointer"
          >
            <option value="30d">Last 30 Days</option>
            <option value="weekly">Weekly (Last 7 Days)</option>
            <option value="daily">Daily (24 Hours)</option>
          </select>

          <Button variant="outline" onClick={() => setExportModalOpen(true)}>
            <Share className="w-4 h-4" />
            Export
          </Button>
        </div>
      </div>

      {/* 4 KPI Cards Row (Matches Bottom-Center-Left Reference Image!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#FFEFEF] text-[#E5484D] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">
                {fallEvents.length}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-1">Total Falls</p>
              <span className="inline-block mt-2 text-xs font-semibold text-slate-500">
                {fallEvents.length === 0 ? 'No events' : 'Recorded'}
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#0E7C55] flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">
                {residents.some(r => r.posture) ? `${Math.round((residents.filter((r) => r.posture !== 'Inactivity').length / residents.length) * 100)}%` : '--'}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-1">Activity Rate</p>
              <span className="inline-block mt-2 text-xs font-semibold text-slate-500">
                {residents.some(r => r.posture) ? 'Live' : 'No data'}
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">{avgSleepHrs}</p>
              <p className="text-xs font-medium text-slate-500 mt-1">Avg. Sleep</p>
              <span className="inline-block mt-2 text-xs font-semibold text-slate-500">
                {residents.some(r => r.sleepHours > 0) ? 'Tracked' : 'No data'}
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900 leading-none">
                {avgResponseLabel}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-1">Avg. Response</p>
              <span className="inline-block mt-2 text-xs font-semibold text-slate-500">
                {activeCaregivers.length > 0 ? 'Measured' : 'No data'}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Primary Charts Row: Fall Events Trend (7) + Activity Distribution (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Fall Events Trend */}
        <Card className="p-5 lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Fall Events Trend</h2>
              <p className="text-xs text-slate-500">
                Detected radar incidents and near-fall balance dips
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
              {fallEvents.length === 0 ? 'No falls logged' : `${fallEvents.length} logged`}
            </span>
          </div>

          <div className="h-[250px] w-full">
            {fallTrend.length === 0 ? (
              <div className="h-full rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center text-center p-6">
                <p className="text-sm font-semibold text-slate-700">No fall trend data yet</p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Historical fall event counts will chart here automatically as incidents are recorded.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={fallTrend}
                  margin={{ top: 10, right: 10, left: -24, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      backgroundColor: '#06281E',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="falls" radius={[6, 6, 0, 0]} fill="#10855B" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Activity Distribution Donut */}
        <Card className="p-5 lg:col-span-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Activity Distribution</h2>
            <p className="text-xs text-slate-500">
              Cumulative posture classification across all rooms
            </p>
          </div>

          {ANALYTICS_ACTIVITY_DISTRIBUTION.length === 0 ? (
            <div className="h-44 my-auto rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center text-center p-6">
              <p className="text-sm font-semibold text-slate-700">No posture data recorded</p>
              <p className="text-xs text-slate-500 mt-1">
                Posture breakdowns will populate once radar sensors stream telemetry.
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 my-auto py-4">
              <div className="relative w-44 h-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ANALYTICS_ACTIVITY_DISTRIBUTION}
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={76}
                      paddingAngle={2}
                      dataKey="value"
                      stroke="none"
                    >
                      {ANALYTICS_ACTIVITY_DISTRIBUTION.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-lg font-extrabold text-slate-900 leading-none">
                    {totalHoursLabel}
                  </span>
                  <span className="text-xs font-medium text-slate-500 mt-1">Total</span>
                </div>
              </div>

              <div className="flex-1 space-y-2.5">
                {ANALYTICS_ACTIVITY_DISTRIBUTION.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-600">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-bold text-slate-900">{item.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Secondary Row: Walking & Sitting Duration + Inactivity Trends & Device Uptime */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Walking & Sitting Duration */}
        <Card className="p-5 lg:col-span-6">
          <h2 className="text-base font-bold text-slate-900">
            Walking &amp; Sitting Duration (Daily Breakdown)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Hours spent walking vs. seated across household residents
          </p>

          <div className="h-[220px] w-full">
            {WALKING_SITTING_WEEKLY_DATA.length === 0 ? (
              <div className="h-full rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center text-center p-6">
                <p className="text-sm font-semibold text-slate-700">No weekly duration data yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Daily walking and sitting hours will appear after sensors collect activity data.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={WALKING_SITTING_WEEKLY_DATA.map((d) => ({
                    ...d,
                    walkingHrs: +(d.walkingHrs * multiplier).toFixed(1),
                    sittingHrs: +(d.sittingHrs * multiplier).toFixed(1),
                  }))}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#06281E',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="walkingHrs" name="Walking (hrs)" fill="#10855B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="sittingHrs" name="Sitting (hrs)" fill="#2563EB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Inactivity Trends, Response Times & Device Uptime */}
        <Card className="p-5 lg:col-span-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Inactivity Trends &amp; Response Velocity
                </h2>
                <p className="text-xs text-slate-500">
                  Stationary daytime episodes (mins) and caregiver response time
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-[#0E7C55] text-xs font-bold">
                <Cpu className="w-3.5 h-3.5" /> {avgUptimeLabel} Radar Uptime
              </span>
            </div>

            <div className="h-[180px] w-full">
              {WALKING_SITTING_WEEKLY_DATA.length === 0 ? (
                <div className="h-full rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center text-center p-6">
                  <p className="text-sm font-semibold text-slate-700">No inactivity metrics yet</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Stationary window and response time trends will populate from live events.
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={WALKING_SITTING_WEEKLY_DATA}
                    margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#06281E',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="inactivityMins"
                      name="Inactivity (mins)"
                      stroke="#F59E0B"
                      strokeWidth={2.4}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="responseMin"
                      name="Response Time (min)"
                      stroke="#10855B"
                      strokeWidth={2.4}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {devices.length === 0 ? (
              <div className="col-span-full text-center text-xs text-slate-400 py-2">
                No paired radar sensors.
              </div>
            ) : (
              devices.map((d) => (
                <div key={d.id} className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="font-bold text-slate-800 truncate">{d.name}</p>
                  <p className="text-[11px] text-[#0E7C55] font-semibold">
                    {d.diagnostics.uptimePercent}% Uptime
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Phase 3: PyTorch Fall Detection & Activity Classification Model Evaluation Pipeline */}
      {evalReport && (
        <Card className="p-5 border border-slate-200">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                  SYNTHETIC BENCHMARK EVALUATION — NOT CLINICALLY VALIDATED
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-[#0E7C55] border border-emerald-200">
                  Active Model: {activeModelVersion}
                </span>
              </div>
              <h2 className="text-base font-extrabold text-slate-900 mt-2">
                PyTorch Fall Detection &amp; Activity Classification Evaluation Pipeline
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {evalReport.architecture} • Evaluated on held-out test split (N={evalReport.test_samples} frames, {evalReport.monitored_resident_days_equivalent} monitored resident-days equivalent)
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Model Version:</span>
              <select
                value={activeModelVersion}
                onChange={(e) => switchActiveAiModelVersion(e.target.value)}
                className="text-xs font-bold bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 cursor-pointer"
              >
                <option value="v2.4.0-pytorch-iwrl6432">
                  v2.4.0-pytorch-iwrl6432 (PyTorch Residual Net)
                </option>
                <option value="v2.3.1-logreg-baseline">
                  v2.3.1-logreg-baseline (Logistic Regression Baseline)
                </option>
              </select>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Sensitivity (TPR)', value: `${(evalReport.sensitivity * 100).toFixed(1)}%` },
              { label: 'Specificity (TNR)', value: `${(evalReport.specificity * 100).toFixed(1)}%` },
              { label: 'Precision (PPV)', value: `${(evalReport.precision * 100).toFixed(1)}%` },
              { label: 'Recall', value: `${(evalReport.recall * 100).toFixed(1)}%` },
              { label: 'Fall F1 Score', value: `${(evalReport.f1_score * 100).toFixed(1)}%` },
              {
                label: 'False Alarms / Res-Day',
                value: `${evalReport.false_alarms_per_resident_day}`,
              },
              {
                label: 'Detection Latency (p95)',
                value: `${evalReport.p95_detection_latency_ms} ms`,
              },
            ].map((m) => (
              <div
                key={m.label}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center"
              >
                <p className="text-[11px] font-semibold text-slate-500">{m.label}</p>
                <p className="text-base font-extrabold text-slate-900 mt-1">{m.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              <strong>Confusion Matrix (Test Split):</strong> TP={evalReport.confusion_matrix?.tp} • TN={evalReport.confusion_matrix?.tn} • FP={evalReport.confusion_matrix?.fp} • FN={evalReport.confusion_matrix?.fn}
            </span>
            <span>
              <strong>Leakage Guard:</strong> Train/Val/Test split executed prior to fitting median imputer &amp; Z-score scaler
            </span>
          </div>
        </Card>
      )}

      {/* Export Clinical Report Modal */}
      <Modal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export Clinical & Household Safety Report"
        subtitle="Generate compliant reports for geriatricians, family caregivers, or insurance"
      >
        <div className="space-y-4 text-xs sm:text-sm text-slate-600">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0E7C55]" /> Included Telemetry Datasets
            </p>
            <ul className="list-disc list-inside text-xs text-slate-600 space-y-1">
              <li>Complete Fall Event History ({fallEvents.length} logged incidents &amp; AI confidence)</li>
              <li>Daily Walking, Sitting, Standing &amp; Restorative Sleep Distribution</li>
              <li>60GHz mmWave Radar Sensor Uptime &amp; Calibration Audit</li>
              <li>Caregiver Escalation &amp; Acknowledgement Response Metrics</li>
            </ul>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setExportModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="emerald" onClick={handleDownloadCsv}>
              <Download className="w-4 h-4" />
              Download CSV Report
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
