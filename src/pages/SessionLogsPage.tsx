import React, { useEffect, useMemo, useState } from 'react';
import { Download, Eye, Printer, Search, X } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { CustomSelect } from '../components/CustomSelect';
import { SessionLog } from '../types';
import ksuLogo from '../assets/ksu-logo.png';

function formatLogReference(log: SessionLog): string {
  const parts = log.date.split('/');
  const seq = log.id.replace(/\D/g, '').padStart(3, '0') || '001';
  if (parts.length === 3) {
    const [mm, dd, yyyy] = parts;
    return `LOG-${yyyy}-${mm}${dd}-${seq}`;
  }
  return log.id;
}

function getRfidTransactionId(logId: string): string {
  const num = parseInt(logId.replace(/\D/g, ''), 10) || 1;
  const code = 83921 + (num - 1) * 137;
  return `TXN-${code}`;
}

export const SessionLogsPage: React.FC = () => {
  const { sessionLogs, faculty, classrooms, currentUser } = useClassContext();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED'>('ALL');
  const [selectedLog, setSelectedLog] = useState<SessionLog | null>(null);

  useEffect(() => {
    if (!selectedLog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedLog(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLog]);

  const facultyIdByName = useMemo(
    () => new Map(faculty.map((f) => [f.name, f.id])),
    [faculty]
  );

  const iotDeviceByRoom = useMemo(
    () => new Map(classrooms.map((c) => [c.roomName, c.iotDeviceId])),
    [classrooms]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessionLogs.filter((log) => {
      const matchesStatus = statusFilter === 'ALL' || log.status === statusFilter;
      const matchesQuery =
        !q ||
        log.faculty.toLowerCase().includes(q) ||
        log.classroom.toLowerCase().includes(q) ||
        log.subject.toLowerCase().includes(q) ||
        log.section.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [sessionLogs, search, statusFilter]);

  const handleExportCsv = () => {
    const headers = ['Date', 'Time In', 'Time Out', 'Faculty', 'Classroom', 'Subject', 'Section', 'Status'];
    const rows = filtered.map((l) => [
      l.date,
      l.timeIn,
      l.timeOut ?? '-',
      l.faculty,
      l.classroom,
      l.subject,
      l.section,
      l.status,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CLASS_session_logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search faculty, classroom, subject..."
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
          <CustomSelect
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as 'ALL' | 'ACTIVE' | 'COMPLETED')}
            className="w-36"
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'ACTIVE', label: 'Active' },
              { value: 'COMPLETED', label: 'Completed' },
            ]}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden print:border-0 print:shadow-none print:rounded-none print:overflow-visible">
        {/* Official Print-Only Letterhead */}
        <div className="hidden print:block pb-4 mb-4 border-b-2 border-slate-800">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src={ksuLogo}
                alt="Kalinga State University Logo"
                className="w-14 h-14 object-contain"
              />
              <div>
                <div className="text-base font-bold text-slate-900">
                  Kalinga State University
                </div>
                <div className="text-xs text-slate-600">
                  C.L.A.S.S. — Centralized Lock and Access Scheduling System
                </div>
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-600">
              <div className="font-bold text-slate-900 text-xs">CLASSROOM SESSION LOGS</div>
              <div className="mt-0.5">
                Printed: {new Date().toLocaleDateString()} {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div className="font-semibold text-slate-800 mt-0.5">
                Total Records: {filtered.length}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between print:hidden">
          <h2 className="text-sm font-bold text-slate-900">Classroom Session Logs</h2>
          <span className="text-xs font-mono text-slate-400">{filtered.length} records</span>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50 print:bg-slate-100 print:text-slate-700 print:border-slate-300">
                <th className="px-5 py-3 print:px-3 print:py-2">Date</th>
                <th className="px-5 py-3 print:px-3 print:py-2">Time In</th>
                <th className="px-5 py-3 print:px-3 print:py-2">Time Out</th>
                <th className="px-5 py-3 print:px-3 print:py-2">Faculty</th>
                <th className="px-5 py-3 print:px-3 print:py-2">Classroom</th>
                <th className="px-5 py-3 print:px-3 print:py-2">Subject</th>
                <th className="px-5 py-3 print:px-3 print:py-2">Section</th>
                <th className="px-5 py-3 print:px-3 print:py-2">Status</th>
                <th className="px-5 py-3 text-right print:hidden">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 print:divide-slate-200 text-sm print:text-xs">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70 transition-colors print:break-inside-avoid">
                  <td className="px-5 py-3.5 print:px-3 print:py-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {log.date}
                  </td>
                  <td className="px-5 py-3.5 print:px-3 print:py-2 font-mono text-xs text-slate-800 whitespace-nowrap">
                    {log.timeIn}
                  </td>
                  <td className="px-5 py-3.5 print:px-3 print:py-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {log.timeOut || <span className="text-slate-400">—</span>}
                  </td>
                  <td className="px-5 py-3.5 print:px-3 print:py-2 font-medium text-slate-900 whitespace-nowrap">
                    {log.faculty}
                  </td>
                  <td className="px-5 py-3.5 print:px-3 print:py-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {log.classroom}
                  </td>
                  <td className="px-5 py-3.5 print:px-3 print:py-2 text-slate-600">{log.subject}</td>
                  <td className="px-5 py-3.5 print:px-3 print:py-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {log.section}
                  </td>
                  <td className="px-5 py-3.5 print:px-3 print:py-2">
                    <StatusBadge
                      label={log.status}
                      variant={log.status === 'ACTIVE' ? 'green' : 'blue'}
                    />
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap print:hidden">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-sm text-slate-400">
                    No session logs match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Official Print-Only Signature Footer */}
        <div className="hidden print:grid grid-cols-2 gap-12 mt-12 pt-4 text-xs text-slate-700 break-inside-avoid">
          <div>
            <div className="text-[11px] text-slate-500">Prepared by:</div>
            <div className="mt-8 border-t border-slate-400 pt-1.5 font-semibold text-slate-900">
              {currentUser.name}
            </div>
            <div className="text-[11px] text-slate-500">{currentUser.role}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Noted by:</div>
            <div className="mt-8 border-t border-slate-400 pt-1.5 font-semibold text-slate-900">
              Department Chair / Dean
            </div>
            <div className="text-[11px] text-slate-500">Kalinga State University</div>
          </div>
        </div>
      </div>

      {/* Session Details Popup */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl bg-white shadow-2xl border border-slate-200/80 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Session Details</h3>
                <p className="text-xs font-mono text-slate-400 mt-0.5">
                  {formatLogReference(selectedLog)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Close session details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Details List */}
            <div className="px-6 py-2 divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Faculty
                </span>
                <span className="font-medium text-slate-800 text-right">{selectedLog.faculty}</span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Faculty ID
                </span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {facultyIdByName.get(selectedLog.faculty) ?? '—'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Classroom
                </span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {selectedLog.classroom}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Subject
                </span>
                <span className="font-medium text-slate-800 text-right">{selectedLog.subject}</span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Section
                </span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {selectedLog.section}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Date
                </span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {selectedLog.date}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Time In
                </span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {selectedLog.timeIn}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Time Out
                </span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {selectedLog.timeOut || '—'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Status
                </span>
                <StatusBadge
                  label={selectedLog.status}
                  variant={
                    selectedLog.status === 'ACTIVE'
                      ? 'green'
                      : selectedLog.status === 'SCHEDULED'
                      ? 'amber'
                      : 'blue'
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  RFID Transaction
                </span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {getRfidTransactionId(selectedLog.id)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  IoT Device
                </span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {iotDeviceByRoom.get(selectedLog.classroom) ??
                    `ESP32-${selectedLog.classroom.replace(/\D/g, '')}`}
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 pt-2 pb-5">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-sm font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
