import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Plus,
  MapPin,
  Cpu,
  Edit3,
  HeartPulse,
  Activity,
  Moon,
  Phone,
  ShieldCheck,
  Clock,
  Radio,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { Resident, RoomId, PostureState } from '@/types/epo';
import {
  Button,
  Card,
  MiniSparkline,
  Modal,
  Drawer,
  PostureBadge,
} from '@/components/ui/Primitives';

const residentFormSchema = z.object({
  name: z.string().min(2, 'Display name is required'),
  fullName: z.string().min(2, 'Full name is required'),
  age: z.coerce.number().min(45, 'Age must be at least 45').max(115),
  gender: z.enum(['Female', 'Male', 'Other']),
  room: z.enum(['Bedroom 1', 'Bedroom 2', 'Living Room', 'Kitchen', 'Bathroom']),
  assignedDeviceId: z.string().optional(),
  bloodGroup: z.string().min(1, 'Blood group is required'),
  mobilityNotes: z.string().min(4, 'Please enter mobility notes'),
});

type ResidentFormValues = z.infer<typeof residentFormSchema>;

export function ResidentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { residents, devices, addResident, updateResident, addToast } = useEpoStore();

  const [selectedResident, setSelectedResident] = useState<Resident | null>(null);
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingResidentId, setEditingResidentId] = useState<string | null>(null);

  const paramId = searchParams.get('residentId');
  useEffect(() => {
    if (paramId) {
      const found = residents.find((r) => r.id === paramId);
      if (found) setSelectedResident(found);
    }
  }, [paramId, residents]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ResidentFormValues>({
    resolver: zodResolver(residentFormSchema),
    defaultValues: {
      name: '',
      fullName: '',
      age: 74,
      gender: 'Female',
      room: 'Bedroom 1',
      assignedDeviceId: devices[0]?.id ?? '',
      bloodGroup: 'O+',
      mobilityNotes: '',
    },
  });

  const openAddModal = () => {
    setEditingResidentId(null);
    reset({
      name: '',
      fullName: '',
      age: 74,
      gender: 'Female',
      room: 'Bedroom 1',
      assignedDeviceId: devices[0]?.id ?? '',
      bloodGroup: 'O+',
      mobilityNotes: '',
    });
    setModalMode('add');
  };

  const openEditModal = (res: Resident) => {
    setEditingResidentId(res.id);
    reset({
      name: res.name,
      fullName: res.fullName,
      age: res.age,
      gender: res.gender,
      room: res.room,
      assignedDeviceId: res.assignedDeviceId,
      bloodGroup: res.bloodGroup,
      mobilityNotes: res.mobilityNotes,
    });
    setModalMode('edit');
  };

  const onSubmit = (values: ResidentFormValues) => {
    const dev = devices.find((d) => d.id === values.assignedDeviceId);
    if (modalMode === 'edit' && editingResidentId) {
      updateResident(editingResidentId, {
        name: values.name,
        fullName: values.fullName,
        age: values.age,
        gender: values.gender,
        room: values.room as RoomId,
        assignedDeviceId: dev?.id ?? '',
        assignedDeviceName: dev?.name ?? 'Unassigned',
        bloodGroup: values.bloodGroup,
        mobilityNotes: values.mobilityNotes,
      });
    } else {
      addResident({
        name: values.name,
        fullName: values.fullName,
        age: values.age,
        gender: values.gender,
        avatar:
          values.gender === 'Female'
            ? 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=240&q=80'
            : 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=240&q=80',
        room: values.room as RoomId,
        assignedDeviceId: dev?.id ?? '',
        assignedDeviceName: dev?.name ?? 'Unassigned',
        status: 'Active',
        posture: 'Sitting' as PostureState,
        riskLevel: 'Normal',
        heartRate: 0,
        respirationRate: 0,
        sleepHours: 0,
        inactivityMinutes: 0,
        lastUpdate: 'Awaiting telemetry',
        coordinates: { x: 50, y: 50 },
        medicalConditions: [],
        bloodGroup: values.bloodGroup,
        mobilityNotes: values.mobilityNotes,
      });
    }
    setModalMode(null);
  };

  const liveSelectedResident =
    residents.find((r) => r.id === selectedResident?.id) ?? selectedResident;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Residents</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage household residents</p>
        </div>

        <Button variant="emerald" onClick={openAddModal}>
          <Plus className="w-4 h-4" />
          Add Resident
        </Button>
      </div>

      {/* Resident Cards List */}
      <div className="space-y-4">
        {residents.length === 0 ? (
          <Card className="p-10 text-center space-y-3">
            <h2 className="text-base font-bold text-slate-900">No residents added yet</h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Create your first resident profile to start tracking posture, vitals, and fall safety
              alerts in your household.
            </p>
            <div className="pt-1">
              <Button variant="emerald" onClick={openAddModal}>
                <Plus className="w-4 h-4" /> Add First Resident
              </Button>
            </div>
          </Card>
        ) : (
          residents.map((res) => (
          <Card
            key={res.id}
            onClick={() => {
              setSelectedResident(res);
              setSearchParams({ residentId: res.id });
            }}
            className="p-5 hover:border-emerald-300 transition-all cursor-pointer"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              {/* Left: Avatar + Details */}
              <div className="flex items-center gap-4">
                <img
                  src={res.avatar}
                  alt={res.name}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-slate-100 shadow-xs shrink-0"
                />
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-lg font-extrabold text-slate-900">{res.name}</h2>
                    <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-[#0E7C55] border border-emerald-200/80">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      {res.status}
                    </span>
                    <PostureBadge posture={res.posture} size="sm" />
                  </div>

                  <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    Age {res.age} • {res.gender}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-semibold text-slate-700 pt-0.5">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-slate-400" />
                      {res.room}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-slate-400" />
                      {res.assignedDeviceName}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Sparkline + Quick Actions */}
              <div
                className="flex items-center justify-between md:justify-end gap-6"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex flex-col items-end">
                  <MiniSparkline data={res.sparkline} color="#0E7C55" />
                  <span className="text-[11px] text-slate-400 mt-1">
                    24h Activity Rhythm • {res.heartRate} bpm
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(res)}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSelectedResident(res);
                      setSearchParams({ residentId: res.id });
                    }}
                  >
                    Profile
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        )))}
      </div>

      {/* Detailed Resident Profile Drawer */}
      <Drawer
        open={Boolean(liveSelectedResident)}
        onClose={() => {
          setSelectedResident(null);
          setSearchParams({});
        }}
        title={liveSelectedResident?.fullName ?? 'Resident Profile'}
        subtitle={`Assigned to ${liveSelectedResident?.room} • ${liveSelectedResident?.assignedDeviceName}`}
      >
        {liveSelectedResident && (
          <div className="space-y-6">
            {/* Top summary */}
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
              <img
                src={liveSelectedResident.avatar}
                alt={liveSelectedResident.name}
                className="w-16 h-16 rounded-full object-cover border border-slate-200"
              />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-base font-extrabold text-slate-900">
                    {liveSelectedResident.fullName}
                  </h4>
                  <PostureBadge posture={liveSelectedResident.posture} />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Age {liveSelectedResident.age} • {liveSelectedResident.gender} • Blood Group{' '}
                  <span className="font-bold text-slate-700">{liveSelectedResident.bloodGroup}</span>
                </p>
                <div className="flex items-center gap-2 mt-2.5">
                  <Button
                    variant="emerald"
                    size="sm"
                    onClick={() => navigate('/live-monitoring')}
                  >
                    <Radio className="w-3.5 h-3.5" /> Track on Floor Plan
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(liveSelectedResident)}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit Profile
                  </Button>
                </div>
              </div>
            </div>

            {/* Vitals Grid */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl border border-slate-200 text-center">
                <HeartPulse className="w-4 h-4 text-[#0E7C55] mx-auto mb-1" />
                <p className="text-lg font-extrabold text-slate-900">
                  {liveSelectedResident.heartRate} bpm
                </p>
                <p className="text-[11px] text-slate-500">Heart Rate</p>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 text-center">
                <Activity className="w-4 h-4 text-blue-600 mx-auto mb-1" />
                <p className="text-lg font-extrabold text-slate-900">
                  {liveSelectedResident.respirationRate} rpm
                </p>
                <p className="text-[11px] text-slate-500">Respiration</p>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 text-center">
                <Moon className="w-4 h-4 text-purple-600 mx-auto mb-1" />
                <p className="text-lg font-extrabold text-slate-900">
                  {liveSelectedResident.sleepHours} hrs
                </p>
                <p className="text-[11px] text-slate-500">Avg. Sleep</p>
              </div>
            </div>

            {/* Clinical & Mobility Notes */}
            <div className="space-y-2">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Clinical &amp; Mobility Notes
              </h5>
              <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/70 text-xs text-slate-700 leading-relaxed">
                {liveSelectedResident.mobilityNotes}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {liveSelectedResident.medicalConditions.map((cond) => (
                  <span
                    key={cond}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium"
                  >
                    {cond}
                  </span>
                ))}
              </div>
            </div>

            {/* Activity History */}
            <div className="space-y-2.5">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Recent Activity History
              </h5>
              <div className="space-y-2">
                {liveSelectedResident.activityHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <PostureBadge posture={item.activity} size="sm" />
                        <span className="text-xs font-bold text-slate-800">{item.room}</span>
                        <span className="text-[11px] text-slate-400">({item.duration})</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{item.notes}</p>
                    </div>
                    <span className="text-xs font-semibold text-slate-400 shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {item.time}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Emergency Contacts */}
            <div className="space-y-2.5">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Emergency Contacts
              </h5>
              <div className="space-y-2">
                {liveSelectedResident.emergencyContacts.map((ec) => (
                  <div
                    key={ec.id}
                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {ec.name}{' '}
                        <span className="text-[#0E7C55] font-semibold">
                          (Priority #{ec.priority})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {ec.relation} • {ec.phone}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        addToast({
                          title: `Calling ${ec.name}`,
                          description: `Dialing ${ec.phone} via EPO Emergency Voice Bridge...`,
                          variant: 'success',
                        })
                      }
                    >
                      <Phone className="w-3.5 h-3.5 text-[#0E7C55]" /> Call
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Add / Edit Resident Modal */}
      <Modal
        open={modalMode !== null}
        onClose={() => setModalMode(null)}
        title={modalMode === 'edit' ? 'Edit Resident Profile' : 'Add Household Resident'}
        subtitle="Configure resident identity, assigned room, and EPO Sense radar pairing"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Short Display Name
              </label>
              <input
                type="text"
                placeholder="e.g. Grandma, Aunt Meena"
                {...register('name')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
              {errors.name && (
                <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Full Legal / Clinical Name
              </label>
              <input
                type="text"
                placeholder="e.g. Lakshmi Amma"
                {...register('fullName')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
              {errors.fullName && (
                <p className="text-xs text-red-600 mt-1">{errors.fullName.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Age</label>
              <input
                type="number"
                {...register('age')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Gender</label>
              <select
                {...register('gender')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Blood Group</label>
              <input
                type="text"
                {...register('bloodGroup')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Primary Room</label>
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

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Assigned EPO Sense Sensor
              </label>
              <select
                {...register('assignedDeviceId')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="">Unassigned</option>
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.room})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Mobility &amp; Fall Risk Notes
            </label>
            <textarea
              rows={3}
              {...register('mobilityNotes')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalMode(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="emerald">
              <ShieldCheck className="w-4 h-4" />
              {modalMode === 'edit' ? 'Save Changes' : 'Create Resident'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
