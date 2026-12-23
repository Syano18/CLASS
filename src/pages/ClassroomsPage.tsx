import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomSelect } from '../components/CustomSelect';
import { Classroom } from '../types';

type PendingClassroomAction =
  | { type: 'add'; data: Classroom }
  | { type: 'edit'; data: Classroom }
  | { type: 'delete'; data: Classroom };

export const ClassroomsPage: React.FC = () => {
  const {
    classrooms,
    iotDevices,
    addClassroom,
    updateClassroom,
    deleteClassroom,
  } = useClassContext();

  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [viewing, setViewing] = useState<Classroom | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingClassroomAction | null>(null);

  const [classroomId, setClassroomId] = useState('');
  const [roomName, setRoomName] = useState('');
  const [building, setBuilding] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [classroomType, setClassroomType] = useState('');
  const [iotDeviceId, setIotDeviceId] = useState('');

  const nextClassroomId = useMemo(() => {
    const nextNum = String(classrooms.length + 1).padStart(3, '0');
    return `CLS-${nextNum}`;
  }, [classrooms.length]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return classrooms;
    return classrooms.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.roomName.toLowerCase().includes(q) ||
        c.building.toLowerCase().includes(q) ||
        c.roomNumber.toLowerCase().includes(q) ||
        c.classroomType.toLowerCase().includes(q) ||
        c.iotDeviceId.toLowerCase().includes(q) ||
        c.connection.toLowerCase().includes(q) ||
        c.currentStatus.toLowerCase().includes(q)
    );
  }, [classrooms, search]);

  useEffect(() => {
    if (!formOpen && !viewing) return;
    if (pendingAction) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFormOpen(false);
        setViewing(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [formOpen, viewing, pendingAction]);

  const openAdd = () => {
    setEditing(null);
    setClassroomId('');
    setRoomName('');
    setBuilding('');
    setRoomNumber('');
    setClassroomType('');
    setIotDeviceId('');
    setFormOpen(true);
  };

  const openEdit = (room: Classroom) => {
    setEditing(room);
    setClassroomId(room.id);
    setRoomName(room.roomName);
    setBuilding(room.building);
    setRoomNumber(room.roomNumber);
    setClassroomType(room.classroomType);
    setIotDeviceId(room.iotDeviceId);
    setFormOpen(true);
  };

  const selectedDevice = useMemo(
    () => iotDevices.find((d) => d.deviceId === iotDeviceId),
    [iotDevices, iotDeviceId]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!classroomId.trim() || !roomName.trim() || !building.trim() || !roomNumber.trim() || !classroomType.trim() || !iotDeviceId.trim()) {
      return;
    }

    const payload: Classroom = {
      id: editing ? editing.id : classroomId.trim().toUpperCase(),
      roomName: roomName.trim().toUpperCase(),
      building: building.trim(),
      roomNumber: roomNumber.trim(),
      classroomType: classroomType.trim(),
      iotDeviceId: iotDeviceId.trim().toUpperCase(),
      connection: selectedDevice?.networkStatus ?? 'OFFLINE',
      currentStatus: editing ? editing.currentStatus : 'AVAILABLE',
      currentFaculty: editing ? editing.currentFaculty : undefined,
      currentSubject: editing ? editing.currentSubject : undefined,
      currentSection: editing ? editing.currentSection : undefined,
      lastActivity: editing ? editing.lastActivity : undefined,
    };

    setPendingAction({ type: editing ? 'edit' : 'add', data: payload });
  };

  const handleConfirmAction = () => {
    if (!pendingAction) return;
    if (pendingAction.type === 'add') {
      addClassroom(pendingAction.data);
      setFormOpen(false);
    } else if (pendingAction.type === 'edit') {
      updateClassroom(pendingAction.data);
      setFormOpen(false);
    } else if (pendingAction.type === 'delete') {
      deleteClassroom(pendingAction.data.id);
    }
    setPendingAction(null);
  };

  return (
    <div className="space-y-4">
      {/* Amber Note Banner */}
      <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 px-4 py-3 text-xs sm:text-sm text-amber-900">
        <span className="font-bold">Note:</span> C.L.A.S.S is a session logging and monitoring system.
        Classroom doors remain manually operated. No electronic door lock controls are provided.
      </div>

      {/* Search & Add Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search classrooms..."
            className="w-full bg-white rounded-lg border border-slate-200 pl-9 pr-9 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Classroom
        </button>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">CEIT Classrooms</h2>
          <span className="text-xs font-mono text-slate-400">{filtered.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                <th className="px-5 py-3">Classroom ID</th>
                <th className="px-5 py-3">Classroom Name</th>
                <th className="px-5 py-3">Building</th>
                <th className="px-5 py-3">Room No.</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">IoT Device</th>
                <th className="px-5 py-3">Connection</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((room) => (
                <tr key={room.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {room.id}
                  </td>
                  <td className="px-5 py-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {room.roomName}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{room.building}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {room.roomNumber}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{room.classroomType}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {room.iotDeviceId}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <StatusBadge
                      label={room.connection}
                      variant={
                        room.connection === 'CONNECTED'
                          ? 'green'
                          : room.connection === 'WARNING'
                          ? 'amber'
                          : 'red'
                      }
                    />
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <StatusBadge
                      label={room.currentStatus}
                      variant={
                        room.currentStatus === 'ACTIVE'
                          ? 'green'
                          : room.currentStatus === 'SCHEDULED'
                          ? 'amber'
                          : 'slate'
                      }
                    />
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setViewing(room)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-500" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(room)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50/60 hover:border-blue-200 text-xs font-semibold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-blue-600" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: 'delete', data: room })}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50/70 hover:border-rose-200 text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Add / Edit Classroom Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200/80 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Classroom' : 'Add Classroom'}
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
                    Classroom ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={classroomId}
                    onChange={(e) => setClassroomId(e.target.value)}
                    disabled={Boolean(editing)}
                    placeholder={nextClassroomId}
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Classroom Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="e.g. CEIT-206"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Building <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    placeholder="e.g. CEIT Building"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Room Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="e.g. 206"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Classroom Type <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={classroomType}
                    onChange={(e) => setClassroomType(e.target.value)}
                    placeholder="e.g. Laboratory"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    IoT Device <span className="text-rose-500">*</span>
                  </label>
                  <CustomSelect
                    required
                    mono
                    value={iotDeviceId}
                    onChange={setIotDeviceId}
                    placeholder={
                      iotDevices.length === 0
                        ? 'No registered devices — add one in IoT Devices first'
                        : 'Select registered ESP32 device'
                    }
                    options={iotDevices.map((dev) => ({
                      value: dev.deviceId,
                      label: dev.deviceId,
                      sublabel: dev.macAddress,
                    }))}
                  />
                </div>

              </div>

              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/70 rounded-lg px-3.5 py-2.5">
                <span className="font-semibold text-slate-700">Auto-detected fields:</span>{' '}
                Connection, Current Status, Faculty, Subject, Section, and Last Activity update
                automatically from live ESP32 heartbeats and RFID scans.
              </p>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  {editing ? 'Update Classroom' : 'Save Classroom'}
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

      {/* Classroom Details Popup */}
      {viewing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          onClick={() => setViewing(null)}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl bg-white shadow-2xl border border-slate-200/80 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Classroom Details</h3>
                <p className="text-xs font-mono text-slate-400 mt-0.5">{viewing.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Close classroom details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-2 divide-y divide-slate-100 text-sm">
              {[
                { label: 'Classroom ID', value: viewing.id, mono: true },
                { label: 'Classroom Name', value: viewing.roomName, mono: true },
                { label: 'Building', value: viewing.building },
                { label: 'Room Number', value: viewing.roomNumber, mono: true },
                { label: 'Classroom Type', value: viewing.classroomType },
                { label: 'IoT Device', value: viewing.iotDeviceId, mono: true },
                { label: 'Device Connection', value: viewing.connection, badge: 'connection' as const },
                { label: 'Current Status', value: viewing.currentStatus, badge: 'status' as const },
                { label: 'Current Faculty', value: viewing.currentFaculty || '—' },
                { label: 'Current Subject', value: viewing.currentSubject || '—' },
                { label: 'Current Section', value: viewing.currentSection || '—', mono: true },
                { label: 'Last Activity', value: viewing.lastActivity || '—', mono: true },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    {row.label}
                  </span>
                  {row.badge === 'connection' ? (
                    <StatusBadge
                      label={viewing.connection}
                      variant={
                        viewing.connection === 'CONNECTED'
                          ? 'green'
                          : viewing.connection === 'WARNING'
                          ? 'amber'
                          : 'red'
                      }
                    />
                  ) : row.badge === 'status' ? (
                    <StatusBadge
                      label={viewing.currentStatus}
                      variant={
                        viewing.currentStatus === 'ACTIVE'
                          ? 'green'
                          : viewing.currentStatus === 'SCHEDULED'
                          ? 'amber'
                          : 'slate'
                      }
                    />
                  ) : (
                    <span
                      className={`text-right font-medium text-slate-800 ${
                        row.mono ? 'font-mono text-xs' : ''
                      }`}
                    >
                      {row.value}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="px-6 pt-2 pb-5">
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-sm font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Add, Edit, and Delete */}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'delete'
            ? 'Delete Classroom'
            : pendingAction?.type === 'edit'
            ? 'Confirm Classroom Update'
            : 'Confirm New Classroom'
        }
        message={
          pendingAction?.type === 'delete'
            ? `Are you sure you want to delete classroom ${pendingAction.data.roomName} (${pendingAction.data.id})? This action cannot be undone.`
            : pendingAction?.type === 'edit'
            ? `Save the updated details for classroom ${pendingAction.data.roomName} (${pendingAction.data.id})?`
            : pendingAction?.type === 'add'
            ? `Add classroom ${pendingAction.data.roomName} (${pendingAction.data.id}, ${pendingAction.data.classroomType}) linked to ${pendingAction.data.iotDeviceId}?`
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'delete'
            ? 'Yes, Delete'
            : pendingAction?.type === 'edit'
            ? 'Yes, Save Changes'
            : 'Yes, Add Classroom'
        }
        variant={pendingAction?.type === 'delete' ? 'danger' : 'primary'}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
