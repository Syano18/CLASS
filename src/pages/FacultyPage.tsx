import React, { useEffect, useMemo, useState } from 'react';
import { Mail, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { FacultyAccountResult, useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomSelect } from '../components/CustomSelect';
import { Faculty } from '../types';

type PendingAction =
  | { type: 'add'; data: Faculty }
  | { type: 'edit'; data: Faculty }
  | { type: 'remove'; data: Faculty };

export const FacultyPage: React.FC = () => {
  const { faculty, addFaculty, updateFaculty, deleteFaculty } = useClassContext();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Faculty | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const [facultyId, setFacultyId] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [createdNotice, setCreatedNotice] = useState<{
    facultyName: string;
    email: string;
    account: FacultyAccountResult;
  } | null>(null);

  const nextFacultyIdPlaceholder = useMemo(() => {
    const nextNum = String(faculty.length + 1).padStart(3, '0');
    return `KSU-FAC-${nextNum}`;
  }, [faculty.length]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return faculty;
    return faculty.filter(
      (f) =>
        f.id.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q) ||
        f.email.toLowerCase().includes(q)
    );
  }, [faculty, search]);

  const openAdd = () => {
    setEditing(null);
    setFacultyId('');
    setName('');
    setDepartment('');
    setEmail('');
    setStatus('ACTIVE');
    setFormOpen(true);
  };

  const openEdit = (item: Faculty) => {
    setEditing(item);
    setFacultyId(item.id);
    setName(item.name);
    setDepartment(item.department);
    setEmail(item.email);
    setStatus(item.status);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  useEffect(() => {
    if (!formOpen || pendingAction) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeForm();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [formOpen, pendingAction]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!facultyId.trim() || !name.trim() || !department.trim() || !email.trim()) return;
    if (editing) {
      setPendingAction({
        type: 'edit',
        data: {
          ...editing,
          name: name.trim(),
          department: department.trim(),
          email: email.trim(),
          status,
        },
      });
    } else {
      setPendingAction({
        type: 'add',
        data: {
          id: facultyId.trim().toUpperCase(),
          name: name.trim(),
          department: department.trim(),
          email: email.trim(),
          status,
        },
      });
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    if (pendingAction.type === 'add') {
      const target = pendingAction.data;
      setPendingAction(null);
      closeForm();
      const account = await addFaculty(target);
      if (account) {
        setCreatedNotice({
          facultyName: target.name,
          email: target.email,
          account,
        });
      }
      return;
    } else if (pendingAction.type === 'edit') {
      updateFaculty(pendingAction.data);
      closeForm();
    } else if (pendingAction.type === 'remove') {
      deleteFaculty(pendingAction.data.id);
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
            placeholder="Search faculty..."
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
          Add Faculty
        </button>
      </div>

      {/* Temporary Password / SMTP Delivery Notice */}
      {createdNotice && (
        <div
          className={`rounded-xl border px-4 py-3.5 text-xs flex items-start justify-between gap-4 ${
            createdNotice.account.emailSent
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-3">
            <Mail
              className={`w-4 h-4 mt-0.5 shrink-0 ${
                createdNotice.account.emailSent ? 'text-emerald-600' : 'text-amber-600'
              }`}
            />
            <div className="space-y-1">
              <div className="font-bold">
                {createdNotice.account.emailSent
                  ? `Portal account created & temporary password emailed to ${createdNotice.email}`
                  : `Portal account created for ${createdNotice.facultyName} (SMTP email not sent)`}
              </div>
              <div className="font-mono text-[11px]">
                Username: <strong>{createdNotice.account.username}</strong> · Temporary Password:{' '}
                <strong>{createdNotice.account.tempPassword}</strong>
              </div>
              {!createdNotice.account.emailSent && createdNotice.account.emailError && (
                <div className="text-[11px] opacity-85">
                  SMTP note: {createdNotice.account.emailError}. Configure SMTP_HOST, SMTP_USER, and
                  SMTP_PASS in .env to enable automatic email delivery.
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCreatedNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Add / Edit Faculty Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200/80 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Faculty' : 'Add New Faculty'}
              </h2>
              <button
                type="button"
                onClick={closeForm}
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
                    Faculty ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={facultyId}
                    onChange={(e) => setFacultyId(e.target.value)}
                    disabled={Boolean(editing)}
                    placeholder={nextFacultyIdPlaceholder}
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Faculty Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. Computer Engineering"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Email <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@ksu.edu.ph"
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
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
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  {editing ? 'Update Faculty' : 'Save Faculty'}
                </button>
                <button
                  type="button"
                  onClick={closeForm}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-xs font-medium text-slate-600 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Faculty Registry</h2>
          <span className="text-xs font-mono text-slate-400">{filtered.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                <th className="px-5 py-3">Faculty ID</th>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {item.id}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {item.name}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{item.department}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{item.email}</td>
                  <td className="px-5 py-3.5">
                    <StatusBadge
                      label={item.status}
                      variant={item.status === 'ACTIVE' ? 'green' : 'red'}
                    />
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50/60 hover:border-blue-200 text-xs font-semibold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-blue-600" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: 'remove', data: item })}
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

      {/* Confirmation Dialog for Add, Edit, and Remove */}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'remove'
            ? 'Delete Faculty Member'
            : pendingAction?.type === 'edit'
            ? 'Confirm Faculty Update'
            : 'Confirm New Faculty'
        }
        message={
          pendingAction?.type === 'remove'
            ? `Are you sure you want to delete ${pendingAction.data.name} (${pendingAction.data.id}) from the faculty registry? This action cannot be undone.`
            : pendingAction?.type === 'edit'
            ? `Save the updated details for ${pendingAction.data.name} (${pendingAction.data.id})?`
            : pendingAction?.type === 'add'
            ? `Add ${pendingAction.data.name} (${pendingAction.data.id}) to ${pendingAction.data.department}, automatically generate temporary login credentials, and email them to ${pendingAction.data.email}?`
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'remove'
            ? 'Yes, Delete'
            : pendingAction?.type === 'edit'
            ? 'Yes, Save Changes'
            : 'Yes, Add Faculty'
        }
        variant={pendingAction?.type === 'remove' ? 'danger' : 'primary'}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
