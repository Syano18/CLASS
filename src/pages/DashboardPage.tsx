import React from 'react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';

export const DashboardPage: React.FC = () => {
  const { liveRooms, iotDevices, faculty, sessionLogs, setActivePage } = useClassContext();

  const now = new Date();
  const todayStr = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}/${now.getFullYear()}`;
  const activeSessionsCount = liveRooms.filter((r) => r.status === 'ACTIVE').length;
  const todaysSessionsCount = sessionLogs.filter((l) => l.date === todayStr).length;
  const availableCount = liveRooms.filter((r) => r.status === 'AVAILABLE').length;
  const onlineDevices = iotDevices.filter((d) => d.networkStatus === 'CONNECTED').length;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div
          onClick={() => setActivePage('live-status')}
          className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-mono text-xl font-bold">
            {activeSessionsCount}
          </span>
          <div className="mt-3 text-sm font-semibold text-slate-900">Active Sessions</div>
          <div className="text-xs text-slate-400 mt-0.5">in progress now</div>
        </div>

        <div
          onClick={() => setActivePage('session-logs')}
          className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 font-mono text-xl font-bold">
            {todaysSessionsCount}
          </span>
          <div className="mt-3 text-sm font-semibold text-slate-900">Today&apos;s Sessions</div>
          <div className="text-xs font-mono text-slate-400 mt-0.5">{todayStr}</div>
        </div>

        <div
          onClick={() => setActivePage('classrooms')}
          className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-mono text-xl font-bold">
            {availableCount}
          </span>
          <div className="mt-3 text-sm font-semibold text-slate-900">Available Classrooms</div>
          <div className="text-xs text-slate-400 mt-0.5">of {liveRooms.length} total</div>
        </div>

        <div
          onClick={() => setActivePage('faculty')}
          className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 font-mono text-xl font-bold">
            {faculty.length}
          </span>
          <div className="mt-3 text-sm font-semibold text-slate-900">Registered Faculty</div>
          <div className="text-xs text-slate-400 mt-0.5">active directory</div>
        </div>

        <div
          onClick={() => setActivePage('iot-devices')}
          className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-mono text-xl font-bold">
            {onlineDevices} / {iotDevices.length}
          </span>
          <div className="mt-3 text-sm font-semibold text-slate-900">Connected IoT Devices</div>
          <div className="text-xs text-slate-400 mt-0.5">
            {iotDevices.length === 0 ? 'no devices registered' : 'all systems nominal'}
          </div>
        </div>
      </div>

      {/* Live Classroom Sessions Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <h2 className="text-sm font-bold text-slate-900">Live Classroom Sessions</h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            LIVE
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                <th className="px-5 py-3">Classroom</th>
                <th className="px-5 py-3">Faculty</th>
                <th className="px-5 py-3">Subject</th>
                <th className="px-5 py-3">Section</th>
                <th className="px-5 py-3">Start Time</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {liveRooms.map((room) => (
                <tr key={room.classroom} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {room.classroom}
                  </td>
                  <td className="px-5 py-3.5 text-slate-700 font-medium">
                    {room.faculty || <span className="text-slate-400">—</span>}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {room.subject || <span className="text-slate-400">—</span>}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {room.section || <span className="text-slate-400">—</span>}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {room.startTime || <span className="text-slate-400">—</span>}
                  </td>
                  <td className="px-5 py-3.5">
                    {room.status === 'ACTIVE' && <StatusBadge label="ACTIVE" variant="green" />}
                    {room.status === 'AVAILABLE' && <StatusBadge label="AVAILABLE" variant="slate" />}
                    {room.status === 'SCHEDULED' && <StatusBadge label="SCHEDULED" variant="amber" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
