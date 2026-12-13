import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  UserPlus,
  Mail,
  Phone,
  Shield,
  Bell,
  Users,
  Check,
  Clock,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { Caregiver } from '@/types/epo';
import { Button, Card, Modal } from '@/components/ui/Primitives';
import { cn } from '@/lib/utils';

const inviteSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email address is required'),
  phone: z.string().min(6, 'Phone number is required'),
  role: z.enum(['Primary Caregiver', 'Family Member', 'Medical Specialist', 'Household Owner']),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

export function CaregiversPage() {
  const {
    caregivers,
    residents,
    inviteCaregiver,
    toggleCaregiverPermission,
    toggleCaregiverNotification,
    toggleCaregiverResidentAssignment,
  } = useEpoStore();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [selectedResidentIdsForInvite, setSelectedResidentIdsForInvite] = useState<string[]>(
    residents.map((r) => r.id)
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '+91 ',
      role: 'Primary Caregiver',
    },
  });

  const onSubmitInvite = (values: InviteFormValues) => {
    inviteCaregiver({
      ...values,
      assignedResidentIds:
        selectedResidentIdsForInvite.length > 0
          ? selectedResidentIdsForInvite
          : residents.map((r) => r.id),
    });
    reset();
    setInviteOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Caregivers</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Invite caregivers, assign residents, and manage RBAC permissions &amp; alert routing
          </p>
        </div>

        <Button variant="emerald" onClick={() => setInviteOpen(true)}>
          <UserPlus className="w-4 h-4" />
          Invite Caregiver
        </Button>
      </div>

      {/* Caregiver Cards Grid */}
      {caregivers.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <h2 className="text-base font-bold text-slate-900">No caregivers added yet</h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Invite family members, nurses, or clinicians to receive fall alerts and manage household
            care.
          </p>
          <div className="pt-1">
            <Button variant="emerald" onClick={() => setInviteOpen(true)}>
              <UserPlus className="w-4 h-4" /> Invite First Caregiver
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {caregivers.map((cg) => (
            <Card key={cg.id} className="p-5 space-y-5">
              {/* Caregiver Profile Header */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  {cg.avatar ? (
                    <img
                      src={cg.avatar}
                      alt={cg.name}
                      className="w-14 h-14 rounded-full object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-[#0E7C55] font-extrabold text-sm flex items-center justify-center">
                      {cg.name
                        .split(' ')
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((p) => p[0]?.toUpperCase())
                        .join('')}
                    </div>
                  )}
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-slate-900">{cg.name}</h2>
                    <span
                      className={cn(
                        'px-2.5 py-0.5 rounded-full text-[11px] font-bold',
                        cg.status === 'On Duty'
                          ? 'bg-emerald-50 text-[#0E7C55] border border-emerald-200'
                          : cg.status === 'Invited'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-blue-50 text-blue-700 border border-blue-200'
                      )}
                    >
                      {cg.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#0E7C55] mt-0.5">{cg.role}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> {cg.email}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" /> {cg.phone}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-right text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                  <Clock className="w-3.5 h-3.5 text-[#0E7C55]" /> {cg.avgResponseTimeMin}m avg
                </span>
                <p className="text-[11px] text-slate-400">{cg.responseRatePercent}% response rate</p>
              </div>
            </div>

            {/* Assigned Residents */}
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-2">
                <Users className="w-3.5 h-3.5 text-[#0E7C55]" /> Assigned Residents
              </p>
              <div className="flex flex-wrap gap-2">
                {residents.length === 0 ? (
                  <span className="text-xs text-slate-400">No residents registered yet</span>
                ) : (
                  residents.map((res) => {
                    const assigned = cg.assignedResidentIds.includes(res.id);
                    return (
                      <button
                        key={res.id}
                        onClick={() => toggleCaregiverResidentAssignment(cg.id, res.id)}
                        className={cn(
                          'inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                          assigned
                            ? 'bg-emerald-50 border-emerald-300 text-[#0E7C55]'
                            : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                        )}
                      >
                        <img
                          src={res.avatar}
                          alt={res.name}
                          className="w-5 h-5 rounded-full object-cover"
                        />
                        <span>{res.name}</span>
                        {assigned && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Manage Permissions */}
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-2">
                <Shield className="w-3.5 h-3.5 text-[#0E7C55]" /> Access Permissions
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: 'acknowledgeEmergencies', label: 'Acknowledge Falls' },
                    { key: 'manageDevices', label: 'Manage Devices' },
                    { key: 'editResidents', label: 'Edit Residents' },
                    { key: 'viewAnalytics', label: 'View Analytics' },
                    { key: 'manageBilling', label: 'Manage Billing' },
                  ] as { key: keyof Caregiver['permissions']; label: string }[]
                ).map((perm) => {
                  const active = cg.permissions[perm.key];
                  return (
                    <button
                      key={perm.key}
                      onClick={() => toggleCaregiverPermission(cg.id, perm.key)}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                        active
                          ? 'bg-[#06281E] text-white border-[#06281E]'
                          : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                      )}
                    >
                      {perm.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notification Preferences */}
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-2">
                <Bell className="w-3.5 h-3.5 text-[#0E7C55]" /> Notification Channels
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: 'push', label: 'Push App' },
                    { key: 'sms', label: 'SMS Alert' },
                    { key: 'whatsapp', label: 'WhatsApp' },
                    { key: 'voiceCallOnHighRisk', label: 'Voice Call' },
                  ] as { key: keyof Caregiver['notifications']; label: string }[]
                ).map((notif) => {
                  const enabled = cg.notifications[notif.key];
                  return (
                    <button
                      key={notif.key}
                      onClick={() => toggleCaregiverNotification(cg.id, notif.key)}
                      className={cn(
                        'flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer',
                        enabled
                          ? 'bg-emerald-50/70 border-emerald-200 text-[#0E7C55]'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      )}
                    >
                      <span>{notif.label}</span>
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full',
                          enabled ? 'bg-emerald-500' : 'bg-slate-300'
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
        ))}
        </div>
      )}

      {/* Invite Caregiver Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Caregiver or Medical Specialist"
        subtitle="Grant household monitoring & emergency escalation access"
      >
        <form onSubmit={handleSubmit(onSubmitInvite)} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              placeholder="e.g. Dr. Arun Kumar or Rahul Nair"
              {...register('name')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
            {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                placeholder="caregiver@example.com"
                {...register('email')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
              {errors.email && (
                <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Phone (+91 India / +49 EU)
              </label>
              <input
                type="text"
                {...register('phone')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
              {errors.phone && (
                <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Caregiver Role</label>
            <select
              {...register('role')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            >
              <option value="Primary Caregiver">Primary Caregiver</option>
              <option value="Family Member">Family Member</option>
              <option value="Medical Specialist">Medical Specialist</option>
              <option value="Household Owner">Co-Owner / Admin</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Assign Residents
            </label>
            <div className="flex flex-wrap gap-2">
              {residents.length === 0 ? (
                <span className="text-xs text-slate-400">No residents added yet.</span>
              ) : (
                residents.map((r) => {
                  const checked = selectedResidentIdsForInvite.includes(r.id);
                  return (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() =>
                        setSelectedResidentIdsForInvite((prev) =>
                          prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                        )
                      }
                      className={cn(
                        'px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer',
                        checked
                          ? 'bg-emerald-50 border-emerald-300 text-[#0E7C55]'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      )}
                    >
                      {r.name}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="emerald">
              Send Caregiver Invite
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
