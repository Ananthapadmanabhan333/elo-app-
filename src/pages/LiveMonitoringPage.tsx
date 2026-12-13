import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Map,
  List,
  Plus,
  Minus,
  Heart,
  Activity,
  ChevronRight,
  CheckCircle2,
  Home,
  Radio,
  Cpu,
  Clock,
  Sliders,
} from 'lucide-react';
import { markersFor, occupancy } from '@/store/eloData';
import { useEpoStore } from '@/store/useEpoStore';
import { PostureState, RoomId, SimulatorScenarioType } from '@/types/epo';
import {
  Button,
  Card,
  PostureBadge,
  SignalBars,
} from '@/components/ui/Primitives';
import { cn } from '@/lib/utils';

const ROOMS: RoomId[] = ['Bedroom 1', 'Bedroom 2', 'Kitchen', 'Living Room', 'Bathroom'];
const POSTURES: PostureState[] = ['Walking', 'Sitting', 'Standing', 'Lying', 'Inactivity'];

export function LiveMonitoringPage() {
  const navigate = useNavigate();
  const {
    residents,
    rooms,
    devices,
    households,
    currentHouseholdId,
    setCurrentHousehold,
    updateResidentPostureAndRoom,
    fallEvents,
    iotArchitecture,
    aiModelGovernance,
    cloudMqttConnected,
    triggerRadarSimulator,
    toggleCloudMqttConnectivity,
  } = useEpoStore();

  const [viewMode, setViewMode] = useState<'floorplan' | 'list'>('floorplan');
  const [selectedResidentId, setSelectedResidentId] = useState<string>(residents[0]?.id ?? '');
  const [selectedRoomFilter, setSelectedRoomFilter] = useState<RoomId | 'All'>('All');
  const [zoom, setZoom] = useState<number>(1);
  const [is3D, setIs3D] = useState<boolean>(false);

  const selectedResident =
    residents.find((r) => r.id === selectedResidentId) ?? residents[0];
  const onlineDevices = devices.filter((d) => d.status === 'Online');
  const activeEmergencies = fallEvents.filter((f) => f.status === 'Active Emergency');
  const markers = markersFor(rooms);
  const deviceInRoom = (room: RoomId) => {
    const reading = rooms.find(r => r.name === room && r.state);
    return reading ? { name: reading.devices[0] + ' · ' + occupancy(reading) } : null;
  };
  const liveStatus = rooms.some(r => r.state === 'Live') ? 'Live'
    : rooms.some(r => r.state === 'Delayed') ? 'Delayed' : devices.length ? 'Offline' : '—';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Live Monitoring
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time location, activity and device status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {households.length > 0 && (
            <div className="relative inline-flex items-center">
              <Home className="w-4 h-4 text-slate-500 absolute left-3 pointer-events-none" />
              <select
                value={currentHouseholdId}
                onChange={(e) => setCurrentHousehold(e.target.value)}
                className="pl-9 pr-8 py-2 text-xs sm:text-sm font-medium bg-white border border-slate-200 rounded-xl text-slate-700 shadow-2xs focus:outline-none focus:border-[#0E7C55] cursor-pointer"
              >
                {households.map((hh) => (
                  <option key={hh.id} value={hh.id}>
                    {hh.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#0E7C55]">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            <span className="w-2 h-2 rounded-full bg-emerald-500 -ml-4" />
            {liveStatus}
          </span>
        </div>
      </div>

      {/* View Switcher & Room Navigation Pills */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shadow-2xs">
          <button
            onClick={() => setViewMode('floorplan')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer',
              viewMode === 'floorplan'
                ? 'bg-[#0E7C55] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Map className="w-4 h-4" />
            Floor Plan
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer',
              viewMode === 'list'
                ? 'bg-[#0E7C55] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <List className="w-4 h-4" />
            List View
          </button>
        </div>

        {/* Room Navigation Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...ROOMS] as const).map((room) => (
            <button
              key={room}
              onClick={() => setSelectedRoomFilter(room)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer',
                selectedRoomFilter === room
                  ? 'bg-emerald-50 border-emerald-300 text-[#0E7C55] font-semibold'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              )}
            >
              {room}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'floorplan' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Interactive Architectural Floor Plan (8 cols) */}
          <Card className="p-5 lg:col-span-8 flex flex-col justify-between relative overflow-hidden">
            <div className="relative w-full min-h-[470px] bg-[#F8FAFC] rounded-2xl border border-slate-200/90 flex items-center justify-center p-4 overflow-hidden">
              {/* Floating Zoom & 2D/3D Controls */}
              <div className="absolute left-4 bottom-12 z-20 flex flex-col gap-1.5 bg-white/95 backdrop-blur-xs p-1.5 rounded-xl border border-slate-200 shadow-md">
                <button
                  onClick={() => setZoom((z) => Math.min(1.25, +(z + 0.1).toFixed(2)))}
                  title="Zoom In"
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setZoom((z) => Math.max(0.85, +(z - 0.1).toFixed(2)))}
                  title="Zoom Out"
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="h-px bg-slate-200 my-0.5" />
                <button
                  onClick={() => setIs3D(false)}
                  className={cn(
                    'w-8 h-7 rounded-lg text-[11px] font-bold cursor-pointer',
                    !is3D ? 'bg-[#0E7C55] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  2D
                </button>
                <button
                  onClick={() => setIs3D(true)}
                  className={cn(
                    'w-8 h-7 rounded-lg text-[11px] font-bold cursor-pointer',
                    is3D ? 'bg-[#0E7C55] text-white' : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  3D
                </button>
              </div>

              {/* Architectural Home Floor Plan Container */}
              <div
                style={{
                  transform: `scale(${zoom}) ${
                    is3D ? 'perspective(950px) rotateX(18deg) rotateZ(-2deg)' : ''
                  }`,
                }}
                className="relative w-full max-w-[760px] aspect-[16/10] bg-[#EFECE6] rounded-lg border-[6px] border-slate-400 shadow-xl transition-transform duration-300 select-none"
              >
                {/* Top Left: Bedroom 1 */}
                <div
                  onClick={() => setSelectedRoomFilter('Bedroom 1')}
                  className={cn(
                    'absolute top-0 left-0 w-[44%] h-[50%] border-r-[5px] border-b-[5px] border-slate-400 p-3 transition-colors cursor-pointer',
                    selectedRoomFilter === 'Bedroom 1'
                      ? 'bg-emerald-50/70'
                      : 'bg-[#F5F2EB] hover:bg-[#FAF8F5]'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Bedroom 1</span>
                    {deviceInRoom('Bedroom 1') && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-[#0E7C55]">
                        {deviceInRoom('Bedroom 1')?.name}
                      </span>
                    )}
                  </div>
                  {/* Furniture: Double Bed */}
                  <div className="mt-2 ml-2 w-24 h-20 rounded-md bg-white border-2 border-slate-300 shadow-2xs flex flex-col justify-between p-1.5">
                    <div className="flex gap-1.5">
                      <div className="w-9 h-4 rounded-xs bg-slate-200" />
                      <div className="w-9 h-4 rounded-xs bg-slate-200" />
                    </div>
                    <div className="w-full h-11 rounded-xs bg-amber-100/80 border border-amber-200/70" />
                  </div>
                  {/* Radar Sweep Circle */}
                  <div className="absolute inset-4 rounded-full bg-emerald-500/10 border border-emerald-500/20 animate-radar pointer-events-none" />
                </div>

                {/* Top Center Corridor / Foyers */}
                <div className="absolute top-0 left-[44%] w-[16%] h-[50%] border-r-[5px] border-b-[5px] border-slate-400 bg-[#EAE5DC] flex flex-col items-center justify-between p-2">
                  <div className="w-full h-10 rounded bg-amber-200/60 border border-amber-300/60" />
                  <span className="text-[10px] font-semibold text-slate-500">Hall</span>
                </div>

                {/* Top Right: Bedroom 2 */}
                <div
                  onClick={() => setSelectedRoomFilter('Bedroom 2')}
                  className={cn(
                    'absolute top-0 left-[60%] w-[40%] h-[50%] border-b-[5px] border-slate-400 p-3 transition-colors cursor-pointer',
                    selectedRoomFilter === 'Bedroom 2'
                      ? 'bg-emerald-50/70'
                      : 'bg-[#F5F2EB] hover:bg-[#FAF8F5]'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Bedroom 2</span>
                    {deviceInRoom('Bedroom 2') && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-[#0E7C55]">
                        {deviceInRoom('Bedroom 2')?.name}
                      </span>
                    )}
                  </div>
                  {/* Bed */}
                  <div className="mt-2 ml-auto mr-2 w-24 h-20 rounded-md bg-white border-2 border-slate-300 shadow-2xs flex flex-col justify-between p-1.5">
                    <div className="flex gap-1.5">
                      <div className="w-9 h-4 rounded-xs bg-slate-200" />
                      <div className="w-9 h-4 rounded-xs bg-slate-200" />
                    </div>
                    <div className="w-full h-11 rounded-xs bg-slate-100 border border-slate-200" />
                  </div>
                </div>

                {/* Bottom Left: Kitchen */}
                <div
                  onClick={() => setSelectedRoomFilter('Kitchen')}
                  className={cn(
                    'absolute top-[50%] left-0 w-[34%] h-[50%] border-r-[5px] border-slate-400 p-3 transition-colors cursor-pointer',
                    selectedRoomFilter === 'Kitchen'
                      ? 'bg-emerald-50/70'
                      : 'bg-[#F4F5F6] hover:bg-white'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Kitchen</span>
                    {deviceInRoom('Kitchen') && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-[#0E7C55]">
                        {deviceInRoom('Kitchen')?.name}
                      </span>
                    )}
                  </div>
                  {/* Kitchen Counter & Sink */}
                  <div className="mt-3 w-12 h-24 rounded bg-slate-200 border border-slate-300 p-1.5 space-y-2">
                    <div className="w-8 h-6 rounded-xs bg-white border border-slate-300" />
                    <div className="w-8 h-8 rounded-xs bg-slate-700 grid grid-cols-2 gap-1 p-1">
                      <span className="rounded-full bg-slate-400" />
                      <span className="rounded-full bg-slate-400" />
                      <span className="rounded-full bg-slate-400" />
                      <span className="rounded-full bg-slate-400" />
                    </div>
                  </div>
                </div>

                {/* Bottom Center: Living Room */}
                <div
                  onClick={() => setSelectedRoomFilter('Living Room')}
                  className={cn(
                    'absolute top-[50%] left-[34%] w-[38%] h-[50%] border-r-[5px] border-slate-400 p-3 transition-colors cursor-pointer',
                    selectedRoomFilter === 'Living Room'
                      ? 'bg-emerald-50/70'
                      : 'bg-[#F5F2EB] hover:bg-[#FAF8F5]'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Living Room</span>
                    {deviceInRoom('Living Room') && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-[#0E7C55]">
                        {deviceInRoom('Living Room')?.name}
                      </span>
                    )}
                  </div>
                  {/* Sofa & Rug */}
                  <div className="mt-6 mx-auto w-36 h-16 rounded-lg bg-amber-100/70 border border-amber-200 flex items-center justify-center">
                    <div className="w-24 h-8 rounded bg-white border border-slate-300 shadow-2xs" />
                  </div>
                  <div className="absolute inset-4 rounded-full bg-blue-500/8 border border-blue-500/15 animate-radar pointer-events-none" />
                </div>

                {/* Bottom Right: Bathroom */}
                <div
                  onClick={() => setSelectedRoomFilter('Bathroom')}
                  className={cn(
                    'absolute top-[50%] left-[72%] w-[28%] h-[50%] p-3 transition-colors cursor-pointer',
                    selectedRoomFilter === 'Bathroom'
                      ? 'bg-emerald-50/70'
                      : 'bg-[#EEF5F3] hover:bg-white'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Bathroom</span>
                    {deviceInRoom('Bathroom') && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-[#0E7C55]">
                        {deviceInRoom('Bathroom')?.name}
                      </span>
                    )}
                  </div>
                  {/* Bathtub */}
                  <div className="mt-4 ml-auto w-14 h-22 rounded-lg bg-white border-2 border-slate-300 p-1">
                    <div className="w-full h-full rounded bg-sky-50 border border-sky-200" />
                  </div>
                </div>

                {/* Resident Markers on Floor Plan */}
                {markers
                  .filter((r) => selectedRoomFilter === 'All' || r.room === selectedRoomFilter)
                  .map((res) => {
                    const isSelected = res.id === selectedResidentId;
                    const markerColor =
                      !res.stale && !res.fall && (!res.posture || res.posture === 'Walking')
                        ? 'bg-[#0E7C55] ring-emerald-400/50'
                        : res.posture === 'Sitting'
                        ? 'bg-blue-600 ring-blue-400/50'
                        : res.fall || res.posture === 'Inactivity'
                        ? 'bg-amber-500 ring-amber-400/50'
                        : 'bg-purple-600 ring-purple-400/50';

                    return (
                      <div
                        key={res.id}
                        style={{
                          left: `${res.coordinates.x}%`,
                          top: `${res.coordinates.y}%`,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedResidentId(isSelected ? '' : res.id);
                          }}
                          className={cn(
                            'relative w-10 h-10 rounded-full text-white flex items-center justify-center shadow-lg ring-4 transition-transform cursor-pointer hover:scale-110',
                            markerColor
                          )}
                        >
                          <span className="absolute inset-0 rounded-full bg-current animate-pulse-ring" />
                          <img
                            src={res.avatar}
                            alt={res.name}
                            className="w-8 h-8 rounded-full object-cover border-2 border-white relative z-10"
                          />
                        </button>

                        {/* Floating Popover Card for Selected Resident (Matches Top-Right Reference Image!) */}
                        {isSelected && (
                          <div className="absolute left-12 -top-6 z-30 w-60 bg-white rounded-2xl border border-slate-200 shadow-2xl p-3.5 animate-in fade-in zoom-in-95 duration-150">
                            <div className="flex items-center gap-3">
                              <img
                                src={res.avatar}
                                alt={res.name}
                                className="w-11 h-11 rounded-full object-cover border border-slate-200"
                              />
                              <div>
                                <p className="text-sm font-extrabold text-slate-900">{res.name}</p>
                                <div className="mt-0.5">
                                  <PostureBadge posture={res.posture} size="sm" />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-xs font-bold text-slate-800">
                              <span className="inline-flex items-center gap-1.5">
                                <Heart className="w-3.5 h-3.5 text-[#E5484D] fill-[#E5484D]" />
                                {res.heartRate} bpm
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Activity className="w-3.5 h-3.5 text-slate-500" />
                                {res.respirationRate} rpm
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-400 mt-1.5">
                              Last update: {res.lastUpdate}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Bottom Legend Bar + Interactive Telemetry Simulator */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#10855B]" /> Normal
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Low Activity
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> High Risk
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E5484D]" /> Fall Detected
                </span>
              </div>

              {/* Interactive Posture & Room Simulator for Selected Resident */}
              {selectedResident && (
                <div className="flex flex-wrap items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/80">
                  <Sliders className="w-3.5 h-3.5 text-[#0E7C55]" />
                  <span className="text-[11px] font-semibold text-slate-600">
                    Simulate {selectedResident.name}:
                  </span>
                  <select
                    value={selectedResident.posture ?? ''}
                    onChange={(e) =>
                      updateResidentPostureAndRoom(
                        selectedResident.id,
                        e.target.value as PostureState,
                        selectedResident.room
                      )
                    }
                    className="text-xs font-semibold bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-700 cursor-pointer"
                  >
                    {POSTURES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedResident.room}
                    onChange={(e) =>
                      updateResidentPostureAndRoom(
                        selectedResident.id,
                        selectedResident.posture,
                        e.target.value as RoomId
                      )
                    }
                    className="text-xs font-semibold bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-700 cursor-pointer"
                  >
                    {ROOMS.map((rm) => (
                      <option key={rm} value={rm}>
                        {rm}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </Card>

          {/* Right Panel: Resident Cards & Home Status (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {residents.length === 0 ? (
              <Card className="p-6 text-center space-y-2.5">
                <p className="text-sm font-bold text-slate-800">No residents monitored yet</p>
                <p className="text-xs text-slate-500">
                  Add a resident profile and pair a 60GHz radar sensor to see live room tracking.
                </p>
                <Button variant="emerald" size="sm" onClick={() => navigate('/residents')}>
                  Add Resident
                </Button>
              </Card>
            ) : (
              residents.map((res) => {
                const isSelected = res.id === selectedResident?.id;
                return (
                  <Card
                    key={res.id}
                    onClick={() => setSelectedResidentId(res.id)}
                    className={cn(
                      'p-4 transition-all cursor-pointer',
                      isSelected
                        ? 'border-[#0E7C55] ring-2 ring-[#0E7C55]/15'
                        : 'hover:border-slate-300'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3.5">
                        <img
                          src={res.avatar}
                          alt={res.name}
                          className="w-12 h-12 rounded-full object-cover border border-slate-200"
                        />
                        <div>
                          <p className="text-base font-extrabold text-slate-900">{res.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{res.room}</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>

                    <div className="mt-3.5 flex items-center justify-between">
                      <PostureBadge posture={res.posture} />
                      <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                        <span>{res.heartRate} bpm</span>
                        <span>•</span>
                        <span>Updated {res.lastUpdate}</span>
                      </div>
                    </div>
                  </Card>
                );
              })
            )}

            {/* Home Status Card */}
            <Card className="p-5">
              <h3 className="text-base font-bold text-slate-900 mb-3.5">Home Status</h3>
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/60 text-xs font-semibold text-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-[#0E7C55] shrink-0" />
                  <span>{rooms.filter(r => r.state === 'Live' && !r.simulated).reduce((total, r) => total + (r.people ?? 0), 0)} Residents Active</span>
                </div>
                <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/60 text-xs font-semibold text-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-[#0E7C55] shrink-0" />
                  <span>{onlineDevices.length} Devices Online</span>
                </div>
                <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/60 text-xs font-semibold text-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-[#0E7C55] shrink-0" />
                  <span>
                    {activeEmergencies.length === 0
                      ? 'No Emergencies'
                      : `${activeEmergencies.length} Active Emergency`}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      ) : (
        /* List View Mode */
        <Card className="overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Real-Time Room & Resident Telemetry List
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live 60GHz mmWave posture classification, vitals, and inactivity timers
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/devices')}>
              <Cpu className="w-4 h-4" /> Sensor Diagnostics
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50/50">
                  <th className="py-3.5 px-5">Resident</th>
                  <th className="py-3.5 px-4">Current Room</th>
                  <th className="py-3.5 px-4">Posture State</th>
                  <th className="py-3.5 px-4">Vitals (HR / Resp)</th>
                  <th className="py-3.5 px-4">Inactivity Timer</th>
                  <th className="py-3.5 px-4">Radar Sensor</th>
                  <th className="py-3.5 px-4">Last Update</th>
                  <th className="py-3.5 px-5 text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {residents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500 text-sm">
                      No residents registered yet. Add residents to monitor live room telemetry.
                    </td>
                  </tr>
                ) : (
                  residents.map((res) => {
                    const dev = devices.find((d) => d.id === res.assignedDeviceId);
                    return (
                      <tr key={res.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <img
                              src={res.avatar}
                              alt={res.name}
                              className="w-9 h-9 rounded-full object-cover"
                            />
                            <div>
                              <p className="font-bold text-slate-900">{res.name}</p>
                              <p className="text-xs text-slate-500">Age {res.age}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 font-semibold text-slate-700">{res.room}</td>
                        <td className="py-4 px-4">
                          <PostureBadge posture={res.posture} />
                        </td>
                        <td className="py-4 px-4 text-xs font-semibold text-slate-700">
                          {res.heartRate} bpm • {res.respirationRate} rpm
                        </td>
                        <td className="py-4 px-4">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {res.inactivityMinutes} mins stationary
                          </span>
                        </td>
                        <td className="py-4 px-4">
                          {dev ? (
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-800">
                                {dev.name}
                              </span>
                              <SignalBars strength={dev.signalStrength} />
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="py-4 px-4 text-xs text-slate-500">{res.lastUpdate}</td>
                        <td className="py-4 px-5 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedResidentId(res.id);
                              setViewMode('floorplan');
                            }}
                          >
                            Locate on Plan
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Phase 3: TI IWRL6432 + ESP32-S3 Radar Simulator & MQTT Edge Autonomy Workbench */}
      <Card className="p-5 border-2 border-amber-200/80 bg-gradient-to-r from-amber-50/40 via-white to-emerald-50/30">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                [SIMULATED SENSOR DATA — NOT REAL HARDWARE]
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Target: TI IWRL6432 60GHz Radar + ESP32-S3 Gateway
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-[#0E7C55] border border-emerald-200">
                AI Model: {aiModelGovernance?.active_model_version ?? '—'}
              </span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900 mt-2">
              TI IWRL6432 Sensor Event Simulator & AWS IoT Core MQTT Pipeline
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Routes clearly labelled simulated 60GHz point-cloud events through MQTT → Timestamp & Deduplication Guard → PyTorch Fall Detection Engine → Database → WebSocket.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => toggleCloudMqttConnectivity()}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2',
                cloudMqttConnected
                  ? 'bg-emerald-50 text-[#0E7C55] border-emerald-300 hover:bg-emerald-100'
                  : 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
              )}
            >
              <Radio className="w-3.5 h-3.5" />
              {cloudMqttConnected
                ? 'AWS IoT Core MQTT: Connected (Click to Simulate Cloud Outage)'
                : `Cloud Offline — ESP32-S3 Edge Autonomous Mode (${
                    iotArchitecture?.ingestion_guard_stats?.offline_buffered_pending ?? 0
                  } Buffered)`}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {(
            [
              { id: 'walking', label: 'Simulate Walking', tone: 'bg-white hover:bg-emerald-50 text-slate-800 border-slate-200' },
              { id: 'sitting', label: 'Simulate Sitting', tone: 'bg-white hover:bg-emerald-50 text-slate-800 border-slate-200' },
              { id: 'standing', label: 'Simulate Standing', tone: 'bg-white hover:bg-emerald-50 text-slate-800 border-slate-200' },
              { id: 'lying', label: 'Simulate Lying', tone: 'bg-white hover:bg-emerald-50 text-slate-800 border-slate-200' },
              { id: 'inactivity', label: 'Simulate Inactivity', tone: 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300' },
              { id: 'possible_fall', label: 'Simulate Possible Fall', tone: 'bg-red-50 hover:bg-red-100 text-[#E5484D] border-red-300 font-extrabold' },
              { id: 'device_offline', label: 'Simulate Device Offline', tone: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300' },
              { id: 'battery_alert', label: 'Simulate Battery Alert', tone: 'bg-orange-50 hover:bg-orange-100 text-orange-800 border-orange-300' },
            ] as { id: SimulatorScenarioType; label: string; tone: string }[]
          ).map((btn) => (
            <button
              key={btn.id}
              onClick={() =>
                triggerRadarSimulator(
                  btn.id,
                  selectedResident?.assignedDeviceId ?? devices[0]?.id,
                  selectedResident?.id,
                  selectedResident?.room ?? 'Bedroom 1'
                )
              }
              className={cn(
                'px-3 py-2.5 rounded-xl border text-xs font-bold transition-all shadow-2xs cursor-pointer text-center',
                btn.tone
              )}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              <strong>MQTT Broker:</strong>{' '}
              {iotArchitecture?.broker?.endpoint ?? '—'}
            </span>
            <span>
              <strong>Validated Events:</strong>{' '}
              {iotArchitecture?.ingestion_guard_stats?.total_validated ?? 0}
            </span>
            <span>
              <strong>Deduplicated Drops:</strong>{' '}
              {iotArchitecture?.ingestion_guard_stats?.total_duplicates_dropped ?? 0}
            </span>
            <span>
              <strong>ESP32-S3 Offline Buffer:</strong>{' '}
              {iotArchitecture?.ingestion_guard_stats?.offline_buffered_pending ?? 0} pending
            </span>
          </div>
          <span className="text-amber-800 font-semibold">
            All simulator frames carry is_simulated=true &amp; data_source=&quot;SIMULATED_TI_IWRL6432&quot;
          </span>
        </div>
      </Card>
    </div>
  );
}
