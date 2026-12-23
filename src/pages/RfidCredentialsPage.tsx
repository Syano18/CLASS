import React, { useMemo, useState } from 'react';
import { Plus, Power, Search, X } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomSelect } from '../components/CustomSelect';
import { RfidCredential } from '../types';

type PendingRfidAction =
  | {
      type: 'add';
      data: {
        facultyId: string;
        facultyName: string;
        cardUid: string;
        status: 'ACTIVE' | 'INACTIVE';
      };
    }
  | { type: 'toggle'; data: RfidCredential };

function maskUid(uid: string): string {
  const parts = uid.split(':');
  if (parts.length < 4) return uid;
  return `${parts[0]}:${parts[1]}:${parts[2]}:**:**`;
}

export const RfidCredentialsPage: React.FC = () => {
  const { rfidCredentials, faculty, addRfid, toggleRfidStatus } = useClassContext();
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rfidCredentials;
    return rfidCredentials.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.facultyName.toLowerCase().includes(q) ||
        c.facultyId.toLowerCase().includes(q) ||
        c.cardUid.toLowerCase().includes(q) ||
        c.status.toLowerCase().includes(q)
    );
  }, [rfidCredentials, search]);

  const [selectedFacultyId, setSelectedFacultyId] = useState(faculty[0]?.id ?? '');
  const [cardUid, setCardUid] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [pendingAction, setPendingAction] = useState<PendingRfidAction | null>(null);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fac = faculty.find((f) => f.id === selectedFacultyId);
    if (!fac || !cardUid.trim()) return;
    setPendingAction({
      type: 'add',
      data: {
        facultyId: fac.id,
        facultyName: fac.name,
        cardUid: cardUid.trim().toUpperCase(),
        status,
      },
    });
  };

  const handleConfirmAction = () => {
    if (!pendingAction) return;
    if (pendingAction.type === 'add') {
      addRfid(pendingAction.data);
      setCardUid('');
      setStatus('ACTIVE');
      setModalOpen(false);
    } else if (pendingAction.type === 'toggle') {
      toggleRfidStatus(pendingAction.data.id);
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
            placeholder="Search RFID credentials..."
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
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Register RFID
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">RFID Credentials</h2>
          <span className="text-xs font-mono text-slate-400">{filtered.length} cards</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                <th className="px-5 py-3">RFID ID</th>
                <th className="px-5 py-3">Faculty</th>
                <th className="px-5 py-3">RFID UUID</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Registered</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((cred) => {
                const isShown = !!revealedIds[cred.id];
                return (
                  <tr key={cred.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {cred.id}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                      {cred.facultyName}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="font-mono text-xs text-slate-700">
                        {isShown ? cred.cardUid : maskUid(cred.cardUid)}
                      </span>
                      <button
                        onClick={() => toggleReveal(cred.id)}
                        className="ml-2.5 text-xs text-slate-400 hover:text-blue-600 underline cursor-pointer"
                      >
                        {isShown ? 'hide' : 'show'}
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={cred.status}
                        variant={cred.status === 'ACTIVE' ? 'green' : 'red'}
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {cred.registeredDate}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: 'toggle', data: cred })}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold transition-colors cursor-pointer ${
                          cred.status === 'ACTIVE'
                            ? 'text-rose-600 hover:text-rose-700 hover:bg-rose-50/70 hover:border-rose-200'
                            : 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50/70 hover:border-emerald-200'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {cred.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={modalOpen} title="Register RFID Credential" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Assign to Faculty <span className="text-rose-500">*</span>
            </label>
            <CustomSelect
              required
              value={selectedFacultyId}
              onChange={setSelectedFacultyId}
              placeholder="Select faculty member"
              options={faculty.map((f) => ({
                value: f.id,
                label: f.name,
                sublabel: f.id,
              }))}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              RFID UUID <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={cardUid}
              onChange={(e) => setCardUid(e.target.value)}
              placeholder="04:D9:12:4A:7E"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Status <span className="text-rose-500">*</span>
            </label>
            <CustomSelect
              value={status}
              onChange={(v) => setStatus(v as 'ACTIVE' | 'INACTIVE')}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
          </div>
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
              Register Card
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog for Register, Activate, and Deactivate */}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'add'
            ? 'Confirm RFID Registration'
            : pendingAction?.type === 'toggle'
            ? pendingAction.data.status === 'ACTIVE'
              ? 'Deactivate RFID Credential'
              : 'Activate RFID Credential'
            : ''
        }
        message={
          pendingAction?.type === 'add'
            ? `Register RFID UUID ${pendingAction.data.cardUid} for ${pendingAction.data.facultyName} (${pendingAction.data.facultyId}) with status ${pendingAction.data.status}?`
            : pendingAction?.type === 'toggle'
            ? pendingAction.data.status === 'ACTIVE'
              ? `Are you sure you want to deactivate RFID credential ${pendingAction.data.id} assigned to ${pendingAction.data.facultyName}?`
              : `Are you sure you want to activate RFID credential ${pendingAction.data.id} assigned to ${pendingAction.data.facultyName}?`
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'add'
            ? 'Yes, Register'
            : pendingAction?.type === 'toggle'
            ? pendingAction.data.status === 'ACTIVE'
              ? 'Yes, Deactivate'
              : 'Yes, Activate'
            : 'Confirm'
        }
        variant={
          pendingAction?.type === 'toggle' && pendingAction.data.status === 'ACTIVE'
            ? 'danger'
            : 'primary'
        }
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
