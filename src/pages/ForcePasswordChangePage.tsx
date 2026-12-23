import React, { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import ksuLogo from '../assets/ksu-logo.png';

export const ForcePasswordChangePage: React.FC = () => {
  const { currentUser, changePassword, logout } = useClassContext();
  const [newUsername, setNewUsername] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedUsername = newUsername.trim().toLowerCase();
    if (trimmedUsername.length < 3 || !/^[a-z0-9._-]+$/.test(trimmedUsername)) {
      setError('New username must be at least 3 characters (letters, numbers, ".", "_", or "-").');
      return;
    }
    if (trimmedUsername === currentUser.username.toLowerCase()) {
      setError('New username must be different from your temporary username.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('New password must be different from your temporary password.');
      return;
    }

    setSaving(true);
    const result = await changePassword(currentPassword, trimmedUsername, newPassword);
    setSaving(false);

    if (!result.ok) {
      setError(result.error || 'Failed to update credentials.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1220] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[440px] rounded-2xl bg-[#111B2E] border border-[#1E2D47] px-8 py-9 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src={ksuLogo}
            alt="Kalinga State University Logo"
            className="w-16 h-16 object-contain mb-3 drop-shadow-lg"
          />
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[11px] font-semibold mb-2">
            <KeyRound className="w-3.5 h-3.5" />
            First-Time Login Setup Required
          </div>
          <h1 className="text-xl font-bold text-white">Set Your Username &amp; Password</h1>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Welcome, <span className="text-slate-200 font-semibold">{currentUser.name}</span>.
            Replace your temporary username (
            <span className="font-mono text-blue-400">{currentUser.username}</span>) and temporary
            password before accessing C.L.A.S.S.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
              New Username <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="Choose your permanent username"
              className="w-full rounded-lg bg-[#1A253A] border border-[#2B3B58] px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
              Temporary Password <span className="text-rose-400">*</span>
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter temporary password from email"
              className="w-full rounded-lg bg-[#1A253A] border border-[#2B3B58] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
              autoComplete="current-password"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
              New Password (min 8 characters) <span className="text-rose-400">*</span>
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              className="w-full rounded-lg bg-[#1A253A] border border-[#2B3B58] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
              autoComplete="new-password"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
              Confirm New Password <span className="text-rose-400">*</span>
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full rounded-lg bg-[#1A253A] border border-[#2B3B58] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
              autoComplete="new-password"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full mt-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-semibold text-sm tracking-wider py-2.5 transition-colors shadow-md shadow-blue-600/20 cursor-pointer"
          >
            {saving ? 'SAVING CREDENTIALS...' : 'SAVE USERNAME & PASSWORD'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#1E2D47] flex justify-center">
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
};
