import React, { useMemo, useState } from 'react';
import { KeyRound, Mail, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { FacultyAccountResult, useClassContext } from '../context/ClassContext';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CustomSelect } from '../components/CustomSelect';
import { UserAccount } from '../types';

type PendingUserAction =
  | { type: 'add'; data: Omit<UserAccount, 'id' | 'username' | 'createdAt'> }
  | { type: 'edit'; data: UserAccount & { password?: string } }
  | { type: 'reset'; data: UserAccount }
  | { type: 'delete'; data: UserAccount };

export const UsersPage: React.FC = () => {
  const { currentUser, users, addUser, updateUser, resetUserPassword, deleteUser } = useClassContext();
  const isAdmin = currentUser.role === 'Administrator';
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingUserAction | null>(null);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserAccount['role']>('Department Staff');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [createdNotice, setCreatedNotice] = useState<{
    mode: 'created' | 'reset';
    fullName: string;
    email: string;
    account: FacultyAccountResult;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.id.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, search]);

  const openAdd = () => {
    setEditing(null);
    setFullName('');
    setUsername('');
    setEmail('');
    setPassword('');
    setRole('Department Staff');
    setStatus('ACTIVE');
    setModalOpen(true);
  };

  const openEdit = (user: UserAccount) => {
    setEditing(user);
    setFullName(user.fullName);
    setUsername(user.username);
    setEmail(user.email);
    setPassword('');
    setRole(user.role);
    setStatus(user.status);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;
    if (editing) {
      if (!username.trim()) return;
      setPendingAction({
        type: 'edit',
        data: {
          ...editing,
          fullName: fullName.trim(),
          username: username.trim().toLowerCase(),
          email: email.trim(),
          role,
          status,
          password: password || undefined,
        },
      });
    } else {
      setPendingAction({
        type: 'add',
        data: {
          fullName: fullName.trim(),
          email: email.trim(),
          role,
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
      setModalOpen(false);
      const account = await addUser(target);
      if (account) {
        setCreatedNotice({
          mode: 'created',
          fullName: target.fullName,
          email: target.email,
          account,
        });
      }
      return;
    } else if (pendingAction.type === 'reset') {
      const target = pendingAction.data;
      setPendingAction(null);
      const account = await resetUserPassword(target.id);
      if (account) {
        setCreatedNotice({
          mode: 'reset',
          fullName: target.fullName,
          email: target.email,
          account,
        });
      }
      return;
    } else if (pendingAction.type === 'edit') {
      updateUser(pendingAction.data);
      setModalOpen(false);
    } else if (pendingAction.type === 'delete') {
      deleteUser(pendingAction.data.id);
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
            placeholder="Search user accounts..."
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
          Add User
        </button>
      </div>

      {/* Temporary Credentials / SMTP Delivery Notice */}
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
                {createdNotice.mode === 'reset'
                  ? createdNotice.account.emailSent
                    ? `Password reset & new temporary password emailed to ${createdNotice.email}`
                    : `Password reset for ${createdNotice.fullName} (SMTP email not sent)`
                  : createdNotice.account.emailSent
                  ? `Account created & temporary credentials emailed to ${createdNotice.email}`
                  : `Account created for ${createdNotice.fullName} (SMTP email not sent)`}
              </div>
              <div className="font-mono text-[11px]">
                Username: <strong>{createdNotice.account.username}</strong> · Temp Password:{' '}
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

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">User Accounts</h2>
          <span className="text-xs font-mono text-slate-400">{filtered.length} accounts</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                <th className="px-5 py-3">User ID</th>
                <th className="px-5 py-3">Full Name</th>
                <th className="px-5 py-3">Username</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Created</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {user.id}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {user.fullName}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {user.username}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{user.email}</td>
                  <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{user.role}</td>
                  <td className="px-5 py-3.5">
                    <StatusBadge
                      label={user.status}
                      variant={user.status === 'ACTIVE' ? 'green' : 'red'}
                    />
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {user.createdAt}
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setPendingAction({ type: 'reset', data: user })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-amber-50/70 hover:border-amber-200 text-xs font-semibold text-amber-700 hover:text-amber-800 transition-colors cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                          Reset Password
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(user)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50/60 hover:border-blue-200 text-xs font-semibold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-blue-600" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: 'delete', data: user })}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50/70 hover:border-rose-200 text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-slate-400">
                    No user accounts match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        title={editing ? 'Edit User Account' : 'Add User Account'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Maria Clara"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          {editing ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Username <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. mclara"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  New Password (optional)
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-blue-200/80 bg-blue-50/50 p-3 flex items-start gap-2.5 text-xs text-slate-600">
              <Mail className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
              <span>
                A temporary username and password will be auto-generated and emailed via SMTP. The
                user will be required to change both upon first login.
              </span>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Email <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@ksu.edu.ph"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Role <span className="text-rose-500">*</span>
              </label>
              <CustomSelect
                value={role}
                onChange={(v) => setRole(v as UserAccount['role'])}
                options={[
                  { value: 'Administrator', label: 'Administrator' },
                  { value: 'Department Staff', label: 'Department Staff' },
                  { value: 'Faculty', label: 'Faculty' },
                  { value: 'Viewer', label: 'Viewer' },
                ]}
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
              {editing ? 'Save Changes' : 'Add User'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'delete'
            ? 'Delete User Account'
            : pendingAction?.type === 'reset'
            ? 'Reset User Password'
            : pendingAction?.type === 'edit'
            ? 'Confirm Account Update'
            : 'Confirm New User Account'
        }
        message={
          pendingAction?.type === 'delete'
            ? `Are you sure you want to delete user account ${pendingAction.data.fullName} (@${pendingAction.data.username})? This action cannot be undone.`
            : pendingAction?.type === 'reset'
            ? `Generate a new temporary password for ${pendingAction.data.fullName} (@${pendingAction.data.username}), email it to ${pendingAction.data.email} via SMTP, and require them to set a new password on next login?`
            : pendingAction?.type === 'edit'
            ? `Save the updated account details for ${pendingAction.data.fullName} (@${pendingAction.data.username})?`
            : pendingAction?.type === 'add'
            ? `Create ${pendingAction.data.role} account for ${pendingAction.data.fullName} and email auto-generated temporary username & password to ${pendingAction.data.email}?`
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'delete'
            ? 'Yes, Delete'
            : pendingAction?.type === 'reset'
            ? 'Yes, Reset Password'
            : pendingAction?.type === 'edit'
            ? 'Yes, Save Changes'
            : 'Yes, Create Account'
        }
        variant={pendingAction?.type === 'delete' ? 'danger' : 'primary'}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
