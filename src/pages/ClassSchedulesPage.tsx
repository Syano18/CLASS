import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomSelect } from '../components/CustomSelect';
import { ClassSchedule } from '../types';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type PendingScheduleAction =
  | { type: 'add'; data: Omit<ClassSchedule, 'id'> }
  | { type: 'edit'; data: ClassSchedule }
  | { type: 'delete'; data: ClassSchedule };

function formatTime12Hour(value: string): string {
  const [hStr, mStr] = value.split(':');
  const h = Number(hStr);
  const m = mStr ?? '00';
  if (Number.isNaN(h)) return value;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${m} ${period}`;
}

function parseTimeTo24Hour(value: string, fallback: string): string {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return fallback;
  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

export const ClassSchedulesPage: React.FC = () => {
  const {
    currentUser,
    schedules,
    faculty,
    subjects,
    sections,
    classrooms,
    addSchedule,
    updateSchedule,
    deleteSchedule,
  } = useClassContext();
  const isReadOnly = currentUser.role === 'Faculty' || currentUser.role === 'Viewer';
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return schedules;
    return schedules.filter(
      (s) =>
        s.facultyName.toLowerCase().includes(q) ||
        s.subjectName.toLowerCase().includes(q) ||
        s.sectionName.toLowerCase().includes(q) ||
        s.classroom.toLowerCase().includes(q) ||
        s.day.toLowerCase().includes(q) ||
        s.timeSlot.toLowerCase().includes(q)
    );
  }, [schedules, search]);
  const [editing, setEditing] = useState<ClassSchedule | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingScheduleAction | null>(null);

  const [facultyName, setFacultyName] = useState(faculty[0]?.name ?? '');
  const [subjectName, setSubjectName] = useState(subjects[0]?.name ?? '');
  const [sectionName, setSectionName] = useState(sections[0]?.name ?? '');
  const [classroom, setClassroom] = useState(classrooms[0]?.roomName ?? '');
  const [day, setDay] = useState('Monday');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:30');
  const [timeError, setTimeError] = useState('');

  const openAdd = () => {
    setEditing(null);
    setFacultyName(faculty[0]?.name ?? '');
    setSubjectName(subjects[0]?.name ?? '');
    setSectionName(sections[0]?.name ?? '');
    setClassroom(classrooms[0]?.roomName ?? '');
    setDay('Monday');
    setStartTime('08:00');
    setEndTime('09:30');
    setTimeError('');
    setModalOpen(true);
  };

  const openEdit = (sch: ClassSchedule) => {
    setEditing(sch);
    setFacultyName(sch.facultyName);
    setSubjectName(sch.subjectName);
    setSectionName(sch.sectionName);
    setClassroom(sch.classroom);
    setDay(sch.day);
    const [rawStart = '', rawEnd = ''] = sch.timeSlot.split('-');
    setStartTime(parseTimeTo24Hour(rawStart, '08:00'));
    setEndTime(parseTimeTo24Hour(rawEnd, '09:30'));
    setTimeError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!facultyName || !subjectName || !sectionName || !classroom || !startTime || !endTime) return;
    if (endTime <= startTime) {
      setTimeError('End time must be later than start time.');
      return;
    }
    setTimeError('');
    const timeSlot = `${formatTime12Hour(startTime)} - ${formatTime12Hour(endTime)}`;
    if (editing) {
      setPendingAction({
        type: 'edit',
        data: { ...editing, facultyName, subjectName, sectionName, classroom, day, timeSlot },
      });
    } else {
      setPendingAction({
        type: 'add',
        data: { facultyName, subjectName, sectionName, classroom, day, timeSlot },
      });
    }
  };

  const handleConfirmAction = () => {
    if (!pendingAction) return;
    if (pendingAction.type === 'add') {
      addSchedule(pendingAction.data);
      setModalOpen(false);
    } else if (pendingAction.type === 'edit') {
      updateSchedule(pendingAction.data);
      setModalOpen(false);
    } else if (pendingAction.type === 'delete') {
      deleteSchedule(pendingAction.data.id);
    }
    setPendingAction(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search schedules..."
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

        {!isReadOnly && (
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Schedule
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Class Schedules</h2>
          <span className="text-xs font-mono text-slate-400">{filtered.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                <th className="px-5 py-3">Faculty</th>
                <th className="px-5 py-3">Subject</th>
                <th className="px-5 py-3">Section</th>
                <th className="px-5 py-3">Classroom</th>
                <th className="px-5 py-3">Day</th>
                <th className="px-5 py-3">Time</th>
                {!isReadOnly && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((sch) => (
                <tr key={sch.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {sch.facultyName}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{sch.subjectName}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {sch.sectionName}
                  </td>
                  <td className="px-5 py-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {sch.classroom}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{sch.day}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {sch.timeSlot}
                  </td>
                  {!isReadOnly && (
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(sch)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50/60 hover:border-blue-200 text-xs font-semibold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-blue-600" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingAction({ type: 'delete', data: sch })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50/70 hover:border-rose-200 text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        title={editing ? 'Edit Class Schedule' : 'Add Class Schedule'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Faculty <span className="text-rose-500">*</span>
            </label>
            <CustomSelect
              required
              value={facultyName}
              onChange={setFacultyName}
              placeholder="Select faculty"
              options={faculty.map((f) => ({
                value: f.name,
                label: f.name,
                sublabel: f.department,
              }))}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Subject <span className="text-rose-500">*</span>
            </label>
            <CustomSelect
              required
              value={subjectName}
              onChange={setSubjectName}
              placeholder="Select subject"
              options={subjects.map((s) => ({
                value: s.name,
                label: s.name,
                sublabel: s.code,
              }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Section <span className="text-rose-500">*</span>
              </label>
              <CustomSelect
                required
                value={sectionName}
                onChange={setSectionName}
                placeholder="Select section"
                options={sections.map((s) => ({
                  value: s.name,
                  label: s.name,
                  sublabel: s.program,
                }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Classroom <span className="text-rose-500">*</span>
              </label>
              <CustomSelect
                required
                mono
                value={classroom}
                onChange={setClassroom}
                placeholder="Select classroom"
                options={classrooms.map((c) => ({
                  value: c.roomName,
                  label: c.roomName,
                  sublabel: c.building,
                }))}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Day <span className="text-rose-500">*</span>
            </label>
            <CustomSelect
              required
              value={day}
              onChange={setDay}
              options={DAYS.map((d) => ({ value: d, label: d }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Start Time <span className="text-rose-500">*</span>
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setTimeError('');
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                End Time <span className="text-rose-500">*</span>
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setTimeError('');
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
          {timeError && (
            <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {timeError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              {editing ? 'Save Changes' : 'Add Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog for Add, Edit, and Delete */}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'delete'
            ? 'Delete Class Schedule'
            : pendingAction?.type === 'edit'
            ? 'Confirm Schedule Update'
            : 'Confirm New Schedule'
        }
        message={
          pendingAction?.type === 'delete'
            ? `Are you sure you want to delete ${pendingAction.data.subjectName} (${pendingAction.data.sectionName}, ${pendingAction.data.day} ${pendingAction.data.timeSlot})?`
            : pendingAction?.type === 'edit'
            ? `Save updated schedule for ${pendingAction.data.facultyName} — ${pendingAction.data.subjectName} (${pendingAction.data.day}, ${pendingAction.data.timeSlot})?`
            : pendingAction?.type === 'add'
            ? `Add schedule for ${pendingAction.data.facultyName} — ${pendingAction.data.subjectName} in ${pendingAction.data.classroom} (${pendingAction.data.day}, ${pendingAction.data.timeSlot})?`
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'delete'
            ? 'Yes, Delete'
            : pendingAction?.type === 'edit'
            ? 'Yes, Save Changes'
            : 'Yes, Add Schedule'
        }
        variant={pendingAction?.type === 'delete' ? 'danger' : 'primary'}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
