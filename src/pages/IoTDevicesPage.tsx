import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Signal,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomSelect } from '../components/CustomSelect';
import { IoTDevice } from '../types';

type PendingDeviceAction =
  | { type: 'add'; data: IoTDevice }
  | { type: 'edit'; data: IoTDevice }
  | { type: 'delete'; data: IoTDevice };

function getSignalQuality(rssi: number): { label: string; textColor: string } {
  if (rssi >= -55) {
    return { label: 'Excellent', textColor: 'text-emerald-600' };
  }
  if (rssi >= -65) {
    return { label: 'Good', textColor: 'text-blue-600' };
  }
  return { label: 'Fair', textColor: 'text-amber-600' };
}

function formatLastComm(seconds: number): string {
  if (seconds < 0) return 'Never';
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export const IoTDevicesPage: React.FC = () => {
  const {
    iotDevices,
    classrooms,
    liveRooms,
    addIoTDevice,
    updateIoTDevice,
    deleteIoTDevice,
    refreshFromServer,
  } = useClassContext();
  const [pinging, setPinging] = useState(false);
  const [search, setSearch] = useState('');

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return iotDevices;
    return iotDevices.filter(
      (d) =>
        d.deviceId.toLowerCase().includes(q) ||
        d.macAddress.toLowerCase().includes(q) ||
        d.classroom.toLowerCase().includes(q) ||
        d.deviceType.toLowerCase().includes(q) ||
        d.networkStatus.toLowerCase().includes(q) ||
        d.firmware.toLowerCase().includes(q)
    );
  }, [iotDevices, search]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<IoTDevice | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingDeviceAction | null>(null);

  const [deviceId, setDeviceId] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [classroom, setClassroom] = useState('');
  const [deviceType, setDeviceType] = useState('ESP32 + RFID Reader');
  const [firmware, setFirmware] = useState('v2.4.1');

  useEffect(() => {
    if (!formOpen || pendingAction) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFormOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [formOpen, pendingAction]);

  const openAdd = () => {
    setEditing(null);
    setDeviceId('');
    setMacAddress('');
    setClassroom('');
    setDeviceType('ESP32 + RFID Reader');
    setFirmware('v2.4.1');
    setFormOpen(true);
  };

  const openEdit = (dev: IoTDevice) => {
    setEditing(dev);
    setDeviceId(dev.deviceId);
    setMacAddress(dev.macAddress);
    setClassroom(dev.classroom === 'Unassigned' ? '' : dev.classroom);
    setDeviceType(dev.deviceType);
    setFirmware(dev.firmware);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceId.trim() || !macAddress.trim()) return;
    const payload: IoTDevice = {
      deviceId: editing ? editing.deviceId : deviceId.trim().toUpperCase(),
      macAddress: macAddress.trim().toUpperCase(),
      classroom: classroom.trim().toUpperCase() || 'Unassigned',
      deviceType: deviceType.trim() || 'ESP32 + RFID Reader',
      networkStatus: editing ? editing.networkStatus : 'OFFLINE',
      lastCommSeconds: editing ? editing.lastCommSeconds : 0,
      firmware: firmware.trim() || 'v2.4.1',
      rssi: editing ? editing.rssi : -55,
    };
    setPendingAction({ type: editing ? 'edit' : 'add', data: payload });
  };

  const handleConfirmAction = () => {
    if (!pendingAction) return;
    if (pendingAction.type === 'add') {
      addIoTDevice(pendingAction.data);
      setFormOpen(false);
    } else if (pendingAction.type === 'edit') {
      updateIoTDevice(pendingAction.data);
      setFormOpen(false);
    } else if (pendingAction.type === 'delete') {
      deleteIoTDevice(pendingAction.data.deviceId);
    }
    setPendingAction(null);
  };

  const online = iotDevices.filter((d) => d.networkStatus === 'CONNECTED').length;
  const offline = iotDevices.filter((d) => d.networkStatus === 'OFFLINE').length;
  const warning = iotDevices.filter((d) => d.networkStatus === 'WARNING').length;
  const avgRssi =
    iotDevices.length > 0
      ? Math.round(iotDevices.reduce((sum, d) => sum + d.rssi, 0) / iotDevices.length)
      : 0;
  const seenDevices = iotDevices.filter((d) => d.lastCommSeconds >= 0);
  const avgHeartbeat =
    seenDevices.length > 0
      ? Math.round(seenDevices.reduce((sum, d) => sum + d.lastCommSeconds, 0) / seenDevices.length)
      : -1;
  const uptimePct = iotDevices.length > 0 ? Math.round((online / iotDevices.length) * 100) : 0;

  const roomStatusByDevice = new Map(liveRooms.map((r) => [r.iotDeviceId, r.status]));

  const handlePingAll = async () => {
    setPinging(true);
    await refreshFromServer();
    setTimeout(() => {
      setPinging(false);
    }, 350);
  };

  return (
    <div className="space-y-5">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Online Devices</div>
            <div className="font-mono text-2xl font-bold text-emerald-600 mt-1">
              {online} <span className="text-sm font-normal text-slate-400">/ {iotDevices.length}</span>
            </div>
            <div className="text-xs text-slate-400 mt-1.5">{uptimePct}% network availability</div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
            <Wifi className="w-5 h-5 text-emerald-600" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Offline Devices</div>
            <div className="font-mono text-2xl font-bold text-slate-800 mt-1">{offline}</div>
            <div className="text-xs text-slate-400 mt-1.5">
              {offline === 0 ? 'All classroom nodes reachable' : `${offline} node(s) unreachable`}
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center shrink-0">
            <WifiOff className="w-5 h-5 text-slate-500" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Warning Alerts</div>
            <div className="font-mono text-2xl font-bold text-amber-500 mt-1">{warning}</div>
            <div className="text-xs text-slate-400 mt-1.5">
              {warning === 0 ? 'No heartbeat timeouts' : 'Check weak signal nodes'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Avg. Signal & Heartbeat</div>
            <div className="font-mono text-2xl font-bold text-blue-600 mt-1">{avgRssi} dBm</div>
            <div className="text-xs text-slate-400 mt-1.5">
              {avgHeartbeat < 0 ? 'No heartbeats yet' : `Avg. last comm: ${formatLastComm(avgHeartbeat)}`}
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
            <Signal className="w-5 h-5 text-blue-600" />
          </div>
        </div>
      </div>

      {/* IoT Device Status Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">IoT Device Status</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live telemetry from ESP32 RFID readers installed across CEIT classrooms
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search devices..."
                className="w-full rounded-lg border border-slate-200 pl-8 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handlePingAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${pinging ? 'animate-spin text-blue-600' : 'text-slate-500'}`} />
              Ping Nodes
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Device
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                <th className="px-5 py-3">Device ID</th>
                <th className="px-5 py-3">MAC Address</th>
                <th className="px-5 py-3">Classroom</th>
                <th className="px-5 py-3">Device Type</th>
                <th className="px-5 py-3">Network Status</th>
                <th className="px-5 py-3">Signal (RSSI)</th>
                <th className="px-5 py-3">Room State</th>
                <th className="px-5 py-3">Last Comm</th>
                <th className="px-5 py-3">Firmware</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredDevices.map((dev) => {
                const signal = getSignalQuality(dev.rssi);
                const roomState = roomStatusByDevice.get(dev.deviceId) ?? 'AVAILABLE';
                return (
                  <tr key={dev.deviceId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {dev.deviceId}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {dev.macAddress}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {dev.classroom}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{dev.deviceType}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge
                        label={dev.networkStatus}
                        variant={
                          dev.networkStatus === 'CONNECTED'
                            ? 'green'
                            : dev.networkStatus === 'WARNING'
                            ? 'amber'
                            : 'red'
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {dev.rssi} dBm
                        </span>
                        <span className={`text-[11px] font-medium ${signal.textColor}`}>
                          ({signal.label})
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge
                        label={roomState}
                        variant={
                          roomState === 'ACTIVE'
                            ? 'green'
                            : roomState === 'SCHEDULED'
                            ? 'amber'
                            : 'slate'
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatLastComm(dev.lastCommSeconds)}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {dev.firmware}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(dev)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50/60 hover:border-blue-200 text-xs font-semibold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-blue-600" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingAction({ type: 'delete', data: dev })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50/70 hover:border-rose-200 text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Register / Edit IoT Device Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200/80 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Edit IoT Device' : 'Register ESP32 IoT Device'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close form"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Device ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={deviceId}
                    onChange={(e) => setDeviceId(e.target.value)}
                    disabled={Boolean(editing)}
                    placeholder="e.g. ESP32-206"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    ESP32 MAC Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={macAddress}
                    onChange={(e) => setMacAddress(e.target.value)}
                    placeholder="e.g. 24:6F:28:A1:20:06"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Assigned Classroom <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <CustomSelect
                    mono
                    value={classroom}
                    onChange={setClassroom}
                    placeholder="Unassigned"
                    options={[
                      { value: '', label: 'Unassigned' },
                      ...classrooms.map((c) => ({
                        value: c.roomName,
                        label: c.roomName,
                        sublabel: c.building,
                      })),
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Device Type <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={deviceType}
                    onChange={(e) => setDeviceType(e.target.value)}
                    placeholder="ESP32 + RFID Reader"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Firmware Version <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={firmware}
                    onChange={(e) => setFirmware(e.target.value)}
                    placeholder="e.g. v2.4.1"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Network Status
                  </label>
                  <input
                    type="text"
                    disabled
                    value={editing ? editing.networkStatus : 'AUTO (Waiting for ESP32 heartbeat)'}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  {editing ? 'Update Device' : 'Register Device'}
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-xs font-medium text-slate-600 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Register, Edit, and Delete */}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'delete'
            ? 'Delete IoT Device'
            : pendingAction?.type === 'edit'
            ? 'Confirm Device Update'
            : 'Confirm ESP32 Registration'
        }
        message={
          pendingAction?.type === 'delete'
            ? `Are you sure you want to delete IoT device ${pendingAction.data.deviceId} (${pendingAction.data.classroom})? This action cannot be undone.`
            : pendingAction?.type === 'edit'
            ? `Save updated configuration for ${pendingAction.data.deviceId} (${pendingAction.data.classroom})?`
            : pendingAction?.type === 'add'
            ? `Register ESP32 device ${pendingAction.data.deviceId} (${pendingAction.data.macAddress}) assigned to ${pendingAction.data.classroom}?`
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'delete'
            ? 'Yes, Delete'
            : pendingAction?.type === 'edit'
            ? 'Yes, Save Changes'
            : 'Yes, Register Device'
        }
        variant={pendingAction?.type === 'delete' ? 'danger' : 'primary'}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
