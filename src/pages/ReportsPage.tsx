import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { CustomSelect } from '../components/CustomSelect';
import ksuLogo from '../assets/ksu-logo.png';

export const ReportsPage: React.FC = () => {
  const { faculty, classrooms, sessionLogs, currentUser } = useClassContext();
  const [dateFrom, setDateFrom] = useState('09/01/2026');
  const [dateTo, setDateTo] = useState('09/12/2026');
  const [selectedFaculty, setSelectedFaculty] = useState('ALL');
  const [selectedClassroom, setSelectedClassroom] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [generated, setGenerated] = useState(false);

  const reportRows = useMemo(() => {
    return sessionLogs.filter((log) => {
      const matchFaculty = selectedFaculty === 'ALL' || log.faculty === selectedFaculty;
      const matchRoom = selectedClassroom === 'ALL' || log.classroom === selectedClassroom;
      const matchStatus = selectedStatus === 'ALL' || log.status === selectedStatus;
      return matchFaculty && matchRoom && matchStatus;
    });
  }, [sessionLogs, selectedFaculty, selectedClassroom, selectedStatus]);

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setGenerated(true);
  };

  const handleExportCsv = () => {
    const headers = ['Date', 'Time In', 'Time Out', 'Faculty', 'Classroom', 'Subject', 'Section', 'Status'];
    const rows = reportRows.map((l) => [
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
    a.download = `CLASS_report_${dateFrom.replace(/\//g, '-')}_to_${dateTo.replace(/\//g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Report Filters Card */}
      <form
        onSubmit={handleGenerate}
        className="w-full bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs print:hidden"
      >
        <h2 className="text-sm font-bold text-slate-900 mb-4">Report Filters</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Date From</label>
            <input
              type="text"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              placeholder="MM/DD/YYYY"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Date To</label>
            <input
              type="text"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              placeholder="MM/DD/YYYY"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Faculty</label>
            <CustomSelect
              value={selectedFaculty}
              onChange={setSelectedFaculty}
              options={[
                { value: 'ALL', label: 'All Faculty' },
                ...faculty.map((f) => ({ value: f.name, label: f.name, sublabel: f.id })),
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Classroom</label>
            <CustomSelect
              value={selectedClassroom}
              onChange={setSelectedClassroom}
              options={[
                { value: 'ALL', label: 'All Classrooms' },
                ...classrooms.map((c) => ({ value: c.roomName, label: c.roomName, sublabel: c.building })),
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Status</label>
            <CustomSelect
              value={selectedStatus}
              onChange={setSelectedStatus}
              options={[
                { value: 'ALL', label: 'All' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'COMPLETED', label: 'Completed' },
              ]}
            />
          </div>
        </div>

        <div className="mt-5">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            Generate Report
          </button>
        </div>
      </form>

      {/* Generated Preview */}
      {generated && (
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
                <div className="font-bold text-slate-900 text-xs">CLASSROOM SESSION REPORT</div>
                <div className="font-mono mt-0.5">
                  Period: {dateFrom} – {dateTo}
                </div>
                <div className="mt-0.5">
                  Printed: {new Date().toLocaleDateString()} {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span>
                <strong>Faculty:</strong> {selectedFaculty === 'ALL' ? 'All Faculty' : selectedFaculty}
                {' · '}
                <strong>Classroom:</strong> {selectedClassroom === 'ALL' ? 'All Classrooms' : selectedClassroom}
                {' · '}
                <strong>Status:</strong> {selectedStatus === 'ALL' ? 'All' : selectedStatus}
              </span>
              <span className="font-semibold text-slate-800">
                Total Records: {reportRows.length}
              </span>
            </div>
          </div>

          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                C.L.A.S.S Session Report ({dateFrom} – {dateTo})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {reportRows.length} matching session record(s)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </div>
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
                  <th className="px-5 py-3 print:px-3 print:py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 print:divide-slate-200 text-sm print:text-xs">
                {reportRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 print:break-inside-avoid">
                    <td className="px-5 py-3 print:px-3 print:py-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="px-5 py-3 print:px-3 print:py-2 font-mono text-xs text-slate-800 whitespace-nowrap">
                      {row.timeIn}
                    </td>
                    <td className="px-5 py-3 print:px-3 print:py-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {row.timeOut || '—'}
                    </td>
                    <td className="px-5 py-3 print:px-3 print:py-2 font-medium text-slate-900 whitespace-nowrap">
                      {row.faculty}
                    </td>
                    <td className="px-5 py-3 print:px-3 print:py-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {row.classroom}
                    </td>
                    <td className="px-5 py-3 print:px-3 print:py-2 text-slate-600">{row.subject}</td>
                    <td className="px-5 py-3 print:px-3 print:py-2">
                      <StatusBadge
                        label={row.status}
                        variant={row.status === 'ACTIVE' ? 'green' : 'blue'}
                      />
                    </td>
                  </tr>
                ))}
                {reportRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-400">
                      No records found for the selected filters.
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
              <div className="text-[11px] text-slate-500">
                Kalinga State University
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
