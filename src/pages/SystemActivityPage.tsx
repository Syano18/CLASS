import React from 'react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { ActivityAction } from '../types';

function getActionVariant(action: ActivityAction) {
  switch (action) {
    case 'SESSION CREATED':
    case 'DEVICE ONLINE':
      return 'green' as const;
    case 'SESSION COMPLETED':
      return 'blue' as const;
    case 'FACULTY UPDATED':
    case 'FACULTY ADDED':
      return 'indigo' as const;
    case 'RFID REGISTERED':
      return 'amber' as const;
    case 'RFID DEACTIVATED':
      return 'red' as const;
    default:
      return 'slate' as const;
  }
}

export const SystemActivityPage: React.FC = () => {
  const { systemActivity } = useClassContext();

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">System Activity Log</h2>
        <span className="text-xs font-mono text-slate-400">{systemActivity.length} events</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
              <th className="px-5 py-3">Date / Time</th>
              <th className="px-5 py-3">User</th>
              <th className="px-5 py-3">Action</th>
              <th className="px-5 py-3">Module</th>
              <th className="px-5 py-3">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {systemActivity.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                  {item.dateTime}
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap">
                  <span className="inline-block px-2 py-0.5 rounded bg-slate-100 font-mono text-xs text-slate-700">
                    {item.user}
                  </span>
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap">
                  <StatusBadge
                    label={item.action}
                    variant={getActionVariant(item.action)}
                    showDot={false}
                  />
                </td>
                <td className="px-5 py-3.5 text-slate-700 font-medium whitespace-nowrap">
                  {item.module}
                </td>
                <td className="px-5 py-3.5 text-slate-600 text-xs sm:text-sm">
                  {item.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
