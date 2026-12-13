import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Plus,
  MoreHorizontal,
  BatteryCharging,
  Cpu,
  RefreshCw,
  Power,
  DownloadCloud,
  CheckCircle2,
  Gauge,
  Activity,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { Device, RoomId } from '@/types/epo';
import {
  Button,
  Card,
  SignalBars,
  Modal,
  Drawer,
} from '@/components/ui/Primitives';

const addDeviceSchema = z.object({
  name: z.string().min(3, 'Device name is required'),
  serialNumber: z.string().min(5, 'Serial number is required'),
  model: z.enum(['EPO Sense Pro 60GHz', 'EPO Sense Bath IP67', 'EPO Care Hub LTE']),
  room: z.enum(['Bedroom 1', 'Bedroom 2', 'Living Room', 'Kitchen', 'Bathroom']),
  assignedResidentId: z.string().optional(),
});

type AddDeviceFormValues = z.infer<typeof addDeviceSchema>;

export function DevicesPage() {
  const {
    devices,
    rooms,
    residents,
    addDevice,
    toggleDeviceStatus,
    updateDeviceFirmware,
    recalibrateDevice,
  } = useEpoStore();

  const deviceData = (device: Device) => {
    const room = rooms.find(r => r.devices.includes(device.id));
    if (!room) return device.model ?? '—';
    const point = room.position?.source === device.id ? room.position : null;
    return [room.people != null ? room.people + ' present' : room.present ? 'Occupied' : null,
      point && ('X ' + point.x.toFixed(2) + ' m · Y ' + point.y.toFixed(2) + ' m'),
      room.emergency ? 'Emergency' : room.fall ? 'Fall detected' : null].filter(Boolean).join(' · ') || '—';
  };
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) ?? null;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddDeviceFormValues>({
    resolver: zodResolver(addDeviceSchema),
    defaultValues: {
      name: `EPO Sense #00${devices.length + 1}`,
      serialNumber: `EPO-SN-60G-88410${devices.length + 1}`,
      model: 'EPO Sense Pro 60GHz',
      room: 'Bedroom 2',
      assignedResidentId: residents[0]?.id ?? '',
    },
  });

  const onSubmitAdd = (values: AddDeviceFormValues) => {
    addDevice({
      name: values.name,
      serialNumber: values.serialNumber,
      model: values.model,
      room: values.room as RoomId,
      assignedResidentId: values.assignedResidentId || undefined,
    });
    reset();
    setAddModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Devices</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage and monitor IoT devices</p>
        </div>

        <Button variant="emerald" onClick={() => setAddModalOpen(true)}>
          <Plus className="w-4 h-4" />
          Add Device
        </Button>
      </div>

      {/* Device Inventory List */}
      <div className="space-y-4">
        {devices.length === 0 ? (
          <Card className="p-10 text-center space-y-3">
            <h2 className="text-base font-bold text-slate-900">No radar devices paired yet</h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Pair an EPO Sense 60GHz mmWave radar sensor or LTE Care Hub to monitor rooms in real
              time.
            </p>
            <div className="pt-1">
              <Button variant="emerald" onClick={() => setAddModalOpen(true)}>
                <Plus className="w-4 h-4" /> Pair First Device
              </Button>
            </div>
          </Card>
        ) : (
          devices.map((dev) => {
          const hasUpdate = dev.firmwareVersion !== dev.latestFirmwareVersion;
          return (
            <Card
              key={dev.id}
              onClick={() => setSelectedDeviceId(dev.id)}
              className="p-5 hover:border-emerald-300 transition-all cursor-pointer"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {/* Hardware Sensor Icon Box */}
                  <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center shadow-2xs shrink-0">
                    <div className="w-5 h-5 rounded-xs bg-[#06281E]" />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-base font-extrabold text-slate-900">{dev.name}</h2>
                      <span className="text-xs font-medium text-slate-400">
                        ({dev.serialNumber})
                      </span>
                      {hasUpdate && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          Update {dev.latestFirmwareVersion} Ready
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-0.5">
                      <span className="font-semibold text-slate-700">
                        {dev.room === 'Bedroom 1' ? 'Bedroom' : dev.room}
                      </span>
                      <span>•</span>
                      <span>{deviceData(dev)}</span>
                      <span>•</span>
                      <span>Firmware {dev.firmwareVersion}</span>
                    </div>
                  </div>
                </div>

                {/* Right Status, Battery, Signal & Menu */}
                <div
                  className="flex flex-wrap items-center justify-between sm:justify-end gap-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                      dev.status === 'Online'
                        ? 'bg-emerald-50 text-[#0E7C55] border-emerald-200/80'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        dev.status === 'Online' ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                    {dev.status}
                  </span>

                  {dev.batteryLevel !== null && (
                    <span
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600"
                      title="Backup LiFePO4 UPS Battery"
                    >
                      <BatteryCharging className="w-4 h-4 text-[#0E7C55]" />
                      {dev.batteryLevel}%
                    </span>
                  )}

                  <SignalBars strength={dev.signalStrength} />

                  <button
                    onClick={() => setSelectedDeviceId(dev.id)}
                    className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 transition-colors cursor-pointer"
                    title="Open Device Diagnostics"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </Card>
          );
        }))}
      </div>

      {/* Device Diagnostics Drawer */}
      <Drawer
        open={Boolean(selectedDevice)}
        onClose={() => setSelectedDeviceId(null)}
        title={selectedDevice ? `${selectedDevice.name} — Radar Diagnostics` : 'Diagnostics'}
        subtitle={
          selectedDevice
            ? `${deviceData(selectedDevice)} • ${selectedDevice.room} • S/N ${selectedDevice.serialNumber}`
            : ''
        }
      >
        {selectedDevice && (
          <div className="space-y-6">
            {/* Status Banner */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500">Current Operational State</p>
                <p className="text-lg font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
                  {selectedDevice.status}
                  <span className="text-xs font-medium text-slate-500">
                    (Last heartbeat: {selectedDevice.lastSeen})
                  </span>
                </p>
              </div>
              <SignalBars strength={selectedDevice.signalStrength} />
            </div>

            {/* Hardware Telemetry Metrics Grid */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                60GHz mmWave Hardware Telemetry
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500">Radar Carrier Freq</span>
                  <p className="text-base font-extrabold text-slate-900 mt-0.5">
                    {selectedDevice.diagnostics.radarFrequencyGhz} GHz
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500">Point-Cloud Density</span>
                  <p className="text-base font-extrabold text-[#0E7C55] mt-0.5">
                    {selectedDevice.diagnostics.pointCloudDensity}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500">Edge Inference Latency</span>
                  <p className="text-base font-extrabold text-slate-900 mt-0.5">
                    {selectedDevice.diagnostics.latencyMs} ms
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500">Packet Loss</span>
                  <p className="text-base font-extrabold text-slate-900 mt-0.5">
                    {selectedDevice.diagnostics.packetLossPercent}%
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500">NPU Thermal Temp</span>
                  <p className="text-base font-extrabold text-slate-900 mt-0.5">
                    {selectedDevice.diagnostics.cpuTempCelsius}°C
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500">30-Day Uptime</span>
                  <p className="text-base font-extrabold text-[#0E7C55] mt-0.5">
                    {selectedDevice.diagnostics.uptimePercent}%
                  </p>
                </div>
              </div>
            </div>

            {/* Firmware & Calibration Info */}
            <div className="p-4 rounded-2xl border border-slate-200 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Installed Firmware</span>
                <span className="font-bold text-slate-900">{selectedDevice.firmwareVersion}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Latest Release</span>
                <span className="font-bold text-[#0E7C55]">
                  {selectedDevice.latestFirmwareVersion}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Mounting Height / FOV</span>
                <span className="font-bold text-slate-900">
                  {selectedDevice.diagnostics.mountingHeightMeters}m •{' '}
                  {selectedDevice.diagnostics.fovDegrees}° Wide
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Last Room Calibration</span>
                <span className="font-bold text-slate-900">
                  {selectedDevice.diagnostics.lastCalibrationDate}
                </span>
              </div>
            </div>

            {/* Interactive Diagnostic Actions */}
            <div className="space-y-2.5 pt-2">
              <Button
                variant="emerald"
                className="w-full"
                onClick={() => recalibrateDevice(selectedDevice.id)}
              >
                <RefreshCw className="w-4 h-4" />
                Run Room Boundary &amp; Reflection Calibration
              </Button>

              <Button
                variant="secondary"
                className="w-full"
                onClick={() => updateDeviceFirmware(selectedDevice.id)}
              >
                <DownloadCloud className="w-4 h-4" />
                {selectedDevice.firmwareVersion === selectedDevice.latestFirmwareVersion
                  ? `Re-verify Firmware (${selectedDevice.firmwareVersion})`
                  : `Install Firmware Update (${selectedDevice.latestFirmwareVersion})`}
              </Button>

              <Button
                variant="outline"
                className="w-full"
                onClick={() => toggleDeviceStatus(selectedDevice.id)}
              >
                <Power className="w-4 h-4" />
                {selectedDevice.status === 'Online'
                  ? 'Simulate Offline State'
                  : 'Restore Sensor Online'}
              </Button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Register New Device Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Register New EPO Sense Device"
        subtitle="Pair a 60GHz mmWave radar sensor or LTE Care Hub to your household"
      >
        <form onSubmit={handleSubmit(onSubmitAdd)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Device Label</label>
              <input
                type="text"
                {...register('name')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
              {errors.name && (
                <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Serial Number</label>
              <input
                type="text"
                {...register('serialNumber')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
              {errors.serialNumber && (
                <p className="text-xs text-red-600 mt-1">{errors.serialNumber.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Hardware Model</label>
              <select
                {...register('model')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              >
                <option value="EPO Sense Pro 60GHz">EPO Sense Pro 60GHz</option>
                <option value="EPO Sense Bath IP67">EPO Sense Bath IP67</option>
                <option value="EPO Care Hub LTE">EPO Care Hub LTE</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Installation Room
              </label>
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

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Primary Resident Monitored
            </label>
            <select
              {...register('assignedResidentId')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            >
              <option value="">Unassigned</option>
              {residents.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="emerald">
              <Cpu className="w-4 h-4" />
              Pair &amp; Calibrate Sensor
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
