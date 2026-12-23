import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Section } from '../types';

type PendingSectionAction =
  | { type: 'add'; data: Omit<Section, 'id'> }
  | { type: 'edit'; data: Section }
  | { type: 'delete'; data: Section };

export const SectionsPage: React.FC = () => {
  const { sections, addSection, updateSection, deleteSection } = useClassContext();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.program.toLowerCase().includes(q) ||
        s.yearLevel.toLowerCase().includes(q) ||
        s.status.toLowerCase().includes(q)
    );
  }, [sections, search]);
  const [editing, setEditing] = useState<Section | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingSectionAction | null>(null);

  const [name, setName] = useState('');
  const [program, setProgram] = useState('');
  const [yearLevel, setYearLevel] = useState('');

  const openAdd = () => {
    setEditing(null);
    setName('');
    setProgram('');
    setYearLevel('');
    setModalOpen(true);
  };

  const openEdit = (sec: Section) => {
    setEditing(sec);
    setName(sec.name);
    setProgram(sec.program);
    setYearLevel(sec.yearLevel);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !program.trim() || !yearLevel.trim()) return;
    if (editing) {
      setPendingAction({
        type: 'edit',
        data: {
          ...editing,
          name: name.trim(),
          program: program.trim(),
          yearLevel: yearLevel.trim(),
        },
      });
    } else {
      setPendingAction({
        type: 'add',
        data: {
          name: name.trim(),
          program: program.trim(),
          yearLevel: yearLevel.trim(),
          status: 'ACTIVE',
        },
      });
    }
  };

  const handleConfirmAction = () => {
    if (!pendingAction) return;
    if (pendingAction.type === 'add') {
      addSection(pendingAction.data);
      setModalOpen(false);
    } else if (pendingAction.type === 'edit') {
      updateSection(pendingAction.data);
      setModalOpen(false);
    } else if (pendingAction.type === 'delete') {
      deleteSection(pendingAction.data.id);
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
            placeholder="Search sections..."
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
          Add Section
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Section Registry</h2>
          <span className="text-xs font-mono text-slate-400">{filtered.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                <th className="px-5 py-3">Section</th>
                <th className="px-5 py-3">Program</th>
                <th className="px-5 py-3">Year Level</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((sec) => (
                <tr key={sec.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {sec.name}
                  </td>
                  <td className="px-5 py-3.5 text-slate-700">{sec.program}</td>
                  <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{sec.yearLevel}</td>
                  <td className="px-5 py-3.5">
                    <StatusBadge
                      label={sec.status}
                      variant={sec.status === 'ACTIVE' ? 'green' : 'slate'}
                    />
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(sec)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50/60 hover:border-blue-200 text-xs font-semibold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-blue-600" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: 'delete', data: sec })}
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

      <Modal
        isOpen={modalOpen}
        title={editing ? 'Edit Section' : 'Add Section'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Section Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. BS IT 4A"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Program <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={program}
              onChange={(e) => setProgram(e.target.value)}
              placeholder="e.g. BS Computer Engineering"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Year Level <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={yearLevel}
              onChange={(e) => setYearLevel(e.target.value)}
              placeholder="e.g. 3rd Year"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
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
              {editing ? 'Save Changes' : 'Add Section'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog for Add, Edit, and Delete */}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'delete'
            ? 'Delete Section'
            : pendingAction?.type === 'edit'
            ? 'Confirm Section Update'
            : 'Confirm New Section'
        }
        message={
          pendingAction?.type === 'delete'
            ? `Are you sure you want to delete section ${pendingAction.data.name} (${pendingAction.data.program})? This action cannot be undone.`
            : pendingAction?.type === 'edit'
            ? `Save the updated details for section ${pendingAction.data.name}?`
            : pendingAction?.type === 'add'
            ? `Add section ${pendingAction.data.name} (${pendingAction.data.program}, ${pendingAction.data.yearLevel})?`
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'delete'
            ? 'Yes, Delete'
            : pendingAction?.type === 'edit'
            ? 'Yes, Save Changes'
            : 'Yes, Add Section'
        }
        variant={pendingAction?.type === 'delete' ? 'danger' : 'primary'}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
