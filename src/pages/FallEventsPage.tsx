import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Search,
  Plus,
  ArrowLeft,
  Play,
  Pause,
  Check,
  PhoneCall,
  XSquare,
  CheckCircle2,
  Sparkles,
  UserCheck,
  Eye,
  ShieldAlert,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { FallSeverity, RoomId } from '@/types/epo';
import {
  Button,
  Card,
  SeverityBadge,
  FallStatusBadge,
  Modal,
} from '@/components/ui/Primitives';

const reportEventSchema = z.object({
  residentId: z.string().min(1, 'Please select a resident'),
  room: z.enum(['Bedroom 1', 'Bedroom 2', 'Kitchen', 'Living Room', 'Bathroom']),
  severity: z.enum(['High', 'Medium', 'Low']),
  confidence: z.coerce.number().min(50).max(100),
  notes: z.string().min(3, 'Please enter brief incident observations'),
});

type ReportEventFormValues = z.infer<typeof reportEventSchema>;

export function FallEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    fallEvents,
    residents,
    caregivers,
    acknowledgeFallEvent,
    resolveFallEvent,
    markFallFalseAlarm,
    assignCaregiverToFall,
    requestAssistanceForFall,
    reportNewFallEvent,
    addToast,
  } = useEpoStore();

  const selectedEventIdParam = searchParams.get('eventId');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(selectedEventIdParam);
  const [searchQuery, setSearchQuery] = useState('');
  const [residentFilter, setResidentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateRangeFilter, setDateRangeFilter] = useState('30d');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [falseAlarmModalOpen, setFalseAlarmModalOpen] = useState(false);
  const [falseAlarmReason, setFalseAlarmReason] = useState(
    ''
  );
  const [isPlayingClip, setIsPlayingClip] = useState(false);
  const [radarSkeletonMode, setRadarSkeletonMode] = useState(false);

  useEffect(() => {
    setSelectedEventId(selectedEventIdParam);
  }, [selectedEventIdParam]);

  const openEventDetail = (id: string) => {
    setSelectedEventId(id);
    setSearchParams({ eventId: id });
  };

  const closeEventDetail = () => {
    setSelectedEventId(null);
    setSearchParams({});
    setIsPlayingClip(false);
  };

  const selectedEvent = fallEvents.find((e) => e.id === selectedEventId);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReportEventFormValues>({
    resolver: zodResolver(reportEventSchema),
    defaultValues: {
      residentId: residents[0]?.id ?? '',
      room: 'Bedroom 1',
      severity: 'High',
      confidence: 94,
      notes: '',
    },
  });

  const onSubmitReport = (values: ReportEventFormValues) => {
    const newId = reportNewFallEvent({
      residentId: values.residentId,
      room: values.room as RoomId,
      severity: values.severity as FallSeverity,
      confidence: values.confidence,
      notes: values.notes,
    });
    reset();
    setReportModalOpen(false);
    if (newId) {
      openEventDetail(newId);
    }
  };

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (dateRangeFilter === 'today' ? 0 : dateRangeFilter === '7d' ? 6 : 29));
  const filteredEvents = fallEvents.filter((ev) => {
    const matchesSearch =
      ev.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ev.residentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ev.room.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesResident = residentFilter === 'All' || ev.residentName === residentFilter;
    const matchesStatus = statusFilter === 'All' || ev.status === statusFilter;
    return ev.recordedAt >= start.getTime() && matchesSearch && matchesResident && matchesStatus;
  });

  // Detail View (Matches Middle-Center Reference Image!)
  if (selectedEvent) {
    return (
      <div className="space-y-5">
        {/* Back Button */}
        <div>
          <Button variant="outline" size="sm" onClick={closeEventDetail}>
            <ArrowLeft className="w-4 h-4" />
            Back to Events
          </Button>
        </div>

        <Card className="p-6 space-y-6">
          {/* Event Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                Fall Event – {selectedEvent.id}
              </h1>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FFEFEF] text-[#D9383A] border border-red-200">
                {selectedEvent.severity ?? '—'} Risk
              </span>
            </div>

            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#0E7C55]" />
              <span className="text-xs font-semibold text-slate-500">Assigned Caregiver:</span>
              <select
                value={selectedEvent.assignedCaregiverId ?? ''}
                onChange={(e) => assignCaregiverToFall(selectedEvent.id, e.target.value)}
                className="text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 cursor-pointer"
              >
                <option value="">Unassigned</option>
                {caregivers.map((cg) => (
                  <option key={cg.id} value={cg.id}>
                    {cg.name} ({cg.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 3-Column Detail Grid (Visual Replay | Event Details | Event Timeline) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Visual Clip / Radar Point-Cloud Replay (5 cols) */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 aspect-[16/10] shadow-md group">
                {!radarSkeletonMode ? (
                  <img
                    src="https://images.unsplash.com/photo-1540518614846-7ede433c4573?auto=format&fit=crop&w=900&q=80"
                    alt="Room Fall Reconstruction"
                    className="w-full h-full object-cover opacity-85"
                  />
                ) : (
                  <div className="w-full h-full bg-[#06281E] flex flex-col items-center justify-center p-6 text-emerald-300">
                    <div className="w-32 h-32 rounded-full border border-emerald-400/40 flex items-center justify-center relative animate-pulse">
                      <div className="w-20 h-8 rounded-full bg-red-500/40 border border-red-400 rotate-12" />
                    </div>
                    <p className="text-xs font-mono mt-3 text-emerald-200">
                      60GHz 4D Point-Cloud Trajectory • Z-Height: 0.28m • {selectedEvent.impactVelocityG}G
                    </p>
                  </div>
                )}

                {/* Overlay badge & controls */}
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-900/75 backdrop-blur-xs text-[11px] font-semibold text-white">
                    {selectedEvent.room} • EPO Radar Reconstruction
                  </span>
                </div>

                <button
                  onClick={() => addToast({ title: 'No point cloud is available for this event.' })}
                  className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-white/90 hover:bg-white text-[11px] font-bold text-slate-800 shadow-xs cursor-pointer"
                >
                  {radarSkeletonMode ? 'Room View' : 'Radar Point-Cloud'}
                </button>

                {/* Center Play/Pause Button */}
                <button
                  onClick={() => selectedEvent.durationSeconds ? setIsPlayingClip(!isPlayingClip)
                    : addToast({ title: 'No recording is available for this event.' })}
                  className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-slate-900/70 hover:bg-[#0E7C55] text-white border-2 border-white flex items-center justify-center shadow-xl transition-transform hover:scale-105 cursor-pointer"
                >
                  {isPlayingClip ? (
                    <Pause className="w-6 h-6" />
                  ) : (
                    <Play className="w-6 h-6 ml-0.5 fill-white" />
                  )}
                </button>

                {/* Duration pill bottom-right */}
                <span className="absolute bottom-3 right-3 px-2.5 py-0.5 rounded-md bg-slate-900/80 text-white text-xs font-semibold">
                  {isPlayingClip ? 'Playing 00:08 / 00:20' : `00:${selectedEvent.durationSeconds}`}
                </span>
              </div>

              {/* AI Explanation Box */}
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70 text-xs text-slate-700 leading-relaxed">
                <p className="font-bold text-[#0E7C55] flex items-center gap-1.5 mb-1">
                  <Sparkles className="w-3.5 h-3.5" /> EPO Radar AI Telemetry Explanation
                </p>
                {selectedEvent.aiExplanation}
              </div>
            </div>

            {/* Middle: Event Details Card (3.5 cols -> 4 cols) */}
            <div className="lg:col-span-4 p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-200/70">
                Event Details
              </h2>

              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Resident</span>
                  <span className="font-bold text-slate-900">{selectedEvent.residentName}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Location</span>
                  <span className="font-bold text-slate-900">{selectedEvent.room}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Detected At</span>
                  <span className="font-bold text-slate-900">{selectedEvent.fullTimestamp}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Confidence</span>
                  <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#FFEFEF] text-[#D9383A]">
                    {selectedEvent.confidence}%
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Duration</span>
                  <span className="font-bold text-slate-900">
                    {selectedEvent.durationSeconds} seconds
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Status</span>
                  <FallStatusBadge status={selectedEvent.status} />
                </div>
              </div>

              {selectedEvent.notes && (
                <div className="pt-2 border-t border-slate-200/70 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Caregiver Note: </span>
                  {selectedEvent.notes}
                </div>
              )}
            </div>

            {/* Right: Event Timeline (3 cols) */}
            <div className="lg:col-span-3 p-4 rounded-2xl bg-white border border-slate-200/80">
              <h2 className="text-sm font-bold text-slate-900 mb-4">Event Timeline</h2>
              <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-2.5 before:top-1.5 before:bottom-1.5 before:w-0.5 before:bg-emerald-200">
                {selectedEvent.timeline.map((step, idx) => {
                  const isLast = idx === selectedEvent.timeline.length - 1;
                  return (
                    <div key={step.id} className="relative text-xs">
                      <span
                        className={`absolute -left-[21px] top-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center ${
                          isLast
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-[#0E7C55] text-white'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                      <p className="text-slate-800 leading-snug">
                        <span className="font-bold text-slate-900 mr-1.5">{step.time}</span>
                        {step.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom 3 Action Buttons (Matches Middle-Center Reference Image!) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
            {selectedEvent.status === 'Active Emergency' ? (
              <Button
                variant="emerald"
                size="lg"
                onClick={() => acknowledgeFallEvent(selectedEvent.id)}
                className="w-full font-bold"
              >
                <Check className="w-4 h-4" />
                Acknowledge
              </Button>
            ) : selectedEvent.status === 'Acknowledged' ? (
              <Button
                variant="emerald"
                size="lg"
                onClick={() => resolveFallEvent(selectedEvent.id, 'Verified resident safe.')}
                className="w-full font-bold"
              >
                <Check className="w-4 h-4" />
                Acknowledge &amp; Resolve
              </Button>
            ) : (
              <Button
                variant="emerald"
                size="lg"
                onClick={() => acknowledgeFallEvent(selectedEvent.id)}
                className="w-full font-bold"
              >
                <CheckCircle2 className="w-4 h-4" />
                Re-verify Acknowledgement
              </Button>
            )}

            <Button
              variant="outline"
              size="lg"
              onClick={() => requestAssistanceForFall(selectedEvent.id)}
              className="w-full font-semibold"
            >
              <PhoneCall className="w-4 h-4 text-slate-600" />
              Request Assistance
            </Button>

            <Button
              variant="outline"
              size="lg"
              onClick={() => setFalseAlarmModalOpen(true)}
              className="w-full font-semibold"
            >
              <XSquare className="w-4 h-4 text-slate-600" />
              Mark False Alarm
            </Button>
          </div>
        </Card>

        {/* False Alarm Feedback Modal */}
        <Modal
          open={falseAlarmModalOpen}
          onClose={() => setFalseAlarmModalOpen(false)}
          title={`Report False Alarm — ${selectedEvent.id}`}
          subtitle="Help EPO AI calibrate room radar reflections"
        >
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                What caused this radar trigger?
              </label>
              <textarea
                rows={3}
                value={falseAlarmReason}
                onChange={(e) => setFalseAlarmReason(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:outline-none focus:border-[#0E7C55]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setFalseAlarmModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="coral"
                onClick={() => {
                  markFallFalseAlarm(selectedEvent.id, falseAlarmReason);
                  setFalseAlarmModalOpen(false);
                }}
              >
                Confirm False Alarm
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // Table List View (Matches Middle-Left Reference Image!)
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Fall Events</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            View and manage detected fall events
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" onClick={() => navigate('/emergency-centre')}>
            <ShieldAlert className="w-4 h-4 text-[#E5484D]" />
            Emergency Centre
          </Button>
          <Button variant="emerald" onClick={() => setReportModalOpen(true)}>
            <Plus className="w-4 h-4" />
            Report Event
          </Button>
        </div>
      </div>

      {/* Filters & Table Card */}
      <Card className="p-5 space-y-5">
        {/* Search & Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative lg:col-span-5">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0E7C55]"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={residentFilter}
              onChange={(e) => setResidentFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-700 cursor-pointer"
            >
              <option value="All">All Residents</option>
              {residents.map((r) => (
                <option key={r.id} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-700 cursor-pointer"
            >
              <option value="All">All Status</option>
              <option value="Active Emergency">Active Emergency</option>
              <option value="Acknowledged">Acknowledged</option>
              <option value="Resolved">Resolved</option>
              <option value="False Alarm">False Alarm</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-700 cursor-pointer"
            >
              <option value="30d">Last 30 Days</option>
              <option value="7d">Last 7 Days</option>
              <option value="today">Today</option>
            </select>
          </div>
        </div>

        {/* Events Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 text-xs font-bold text-slate-500">
                <th className="py-3.5 px-4">Event ID</th>
                <th className="py-3.5 px-4">Resident</th>
                <th className="py-3.5 px-4">Room</th>
                <th className="py-3.5 px-4">Time</th>
                <th className="py-3.5 px-4">Confidence</th>
                <th className="py-3.5 px-4">Severity</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No fall events match the current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => openEventDetail(ev.id)}
                    className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                  >
                    <td className="py-4 px-4 font-bold text-blue-600 hover:underline">
                      {ev.id}
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={ev.residentAvatar}
                          alt={ev.residentName}
                          className="w-8 h-8 rounded-full object-cover border border-slate-200"
                        />
                        <span className="font-semibold text-slate-900">{ev.residentName}</span>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-slate-700 font-medium">
                      {ev.room === 'Bedroom 1' ? 'Bedroom' : ev.room}
                    </td>
                    <td className="py-4 px-4 text-slate-600">{ev.timestamp}</td>
                    <td className="py-4 px-4 font-bold text-slate-900">{ev.confidence}%</td>
                    <td className="py-4 px-4">
                      <SeverityBadge severity={ev.severity} />
                    </td>
                    <td className="py-4 px-4">
                      <FallStatusBadge status={ev.status} />
                    </td>
                    <td
                      className="py-4 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {ev.status === 'Active Emergency' && (
                          <Button
                            variant="emerald"
                            size="sm"
                            onClick={() => acknowledgeFallEvent(ev.id)}
                          >
                            Acknowledge
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEventDetail(ev.id)}
                        >
                          <Eye className="w-3.5 h-3.5" /> Inspect
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Report New Fall Event Modal */}
      <Modal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        title="Report / Log Fall Incident"
        subtitle="Manually log an observed fall or trigger a test radar incident"
      >
        <form onSubmit={handleSubmit(onSubmitReport)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Resident</label>
              <select
                {...register('residentId')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                {residents.length === 0 ? (
                  <option value="">No residents added yet</option>
                ) : (
                  residents.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (Age {r.age})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Room</label>
              <select
                {...register('room')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="Bedroom 1">Bedroom 1</option>
                <option value="Bedroom 2">Bedroom 2</option>
                <option value="Living Room">Living Room</option>
                <option value="Kitchen">Kitchen</option>
                <option value="Bathroom">Bathroom</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Severity</label>
              <select
                {...register('severity')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="High">High Risk</option>
                <option value="Medium">Medium Risk</option>
                <option value="Low">Low Risk</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Radar Confidence (%)
              </label>
              <input
                type="number"
                {...register('confidence')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Incident Observations / Notes
            </label>
            <textarea
              rows={3}
              {...register('notes')}
              placeholder="Describe what happened and any immediate assistance provided..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
            {errors.notes && (
              <p className="text-xs text-red-600 mt-1">{errors.notes.message}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setReportModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="emerald">
              Log Incident &amp; Notify Caregivers
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
