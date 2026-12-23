import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Database,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useClassContext } from '../context/ClassContext';
import ksuLogo from '../assets/ksu-logo.png';

interface TableSummary {
  name: string;
  rowCount: number;
}

interface ColumnInfo {
  name: string;
  type: string;
  pk: boolean;
}

export const DatabaseViewerPage: React.FC = () => {
  const { refreshFromServer } = useClassContext();
  const [vaultToken, setVaultToken] = useState<string>('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  const [tables, setTables] = useState<TableSummary[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{
    table: string;
    pkCol: string;
    pkValue: string;
  } | null>(null);

  const handleLock = useCallback(async () => {
    const token = vaultToken;
    setVaultToken('');
    setTables([]);
    setSelectedTable('');
    setColumns([]);
    setRows([]);
    setPassword('');
    setError('');
    setUnlockError('');
    if (token) {
      await fetch('/api/db/lock', {
        method: 'POST',
        headers: { 'x-db-token': token },
      }).catch(() => {});
    }
  }, [vaultToken]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setUnlockError('Please enter the database password.');
      return;
    }
    setUnlocking(true);
    setUnlockError('');
    try {
      const res = await fetch('/api/db/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setUnlockError(data.error || 'Incorrect database password.');
        return;
      }
      setVaultToken(data.token);
      setPassword('');
    } catch {
      setUnlockError('Unable to reach the local backend server. Make sure `npm run dev` is running.');
    } finally {
      setUnlocking(false);
    }
  };

  const loadTables = useCallback(async () => {
    if (!vaultToken) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/db/tables', {
        headers: { 'x-db-token': vaultToken },
      });
      if (res.status === 401) {
        setVaultToken('');
        setUnlockError('Session expired. Please enter the database password again.');
        return;
      }
      if (!res.ok) throw new Error('Unable to load database tables');
      const data = await res.json();
      setTables(data.tables ?? []);
      setSelectedTable((prev) => prev || data.tables?.[0]?.name || '');
    } catch {
      setError('Could not connect to the local SQLite backend. Make sure `npm run dev` is running.');
    } finally {
      setLoading(false);
    }
  }, [vaultToken]);

  const loadTableRows = useCallback(
    async (tableName: string) => {
      if (!tableName || !vaultToken) return;
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/db/table/${encodeURIComponent(tableName)}`, {
          headers: { 'x-db-token': vaultToken },
        });
        if (res.status === 401) {
          setVaultToken('');
          setUnlockError('Session expired. Please enter the database password again.');
          return;
        }
        if (!res.ok) throw new Error('Unable to read table');
        const data = await res.json();
        setColumns(data.columns ?? []);
        setRows(data.rows ?? []);
      } catch {
        setError(`Failed to read table "${tableName}".`);
      } finally {
        setLoading(false);
      }
    },
    [vaultToken]
  );

  useEffect(() => {
    if (vaultToken) {
      loadTables();
    }
  }, [vaultToken, loadTables]);

  useEffect(() => {
    if (vaultToken && selectedTable) {
      loadTableRows(selectedTable);
    }
  }, [vaultToken, selectedTable, loadTableRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }, [rows, search]);

  const pkColumn = useMemo(() => columns.find((c) => c.pk)?.name ?? '', [columns]);

  const handleRefresh = async () => {
    await loadTables();
    if (selectedTable) await loadTableRows(selectedTable);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || !vaultToken) return;
    const { table, pkValue } = pendingDelete;
    setPendingDelete(null);
    setError('');
    try {
      const res = await fetch(
        `/api/db/table/${encodeURIComponent(table)}/${encodeURIComponent(pkValue)}`,
        {
          method: 'DELETE',
          headers: { 'x-db-token': vaultToken },
        }
      );
      if (res.status === 401) {
        setVaultToken('');
        setUnlockError('Session expired. Please enter the database password again.');
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to delete record');
      }
      await loadTables();
      await loadTableRows(table);
      await refreshFromServer();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete record');
    }
  };

  // Password Lock Screen (shown whenever /database is opened)
  if (!vaultToken) {
    return (
      <div className="min-h-screen bg-[#0B1220] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
          <div className="bg-slate-900 px-6 py-5 flex items-center gap-3.5 border-b border-slate-800">
            <img
              src={ksuLogo}
              alt="Kalinga State University Logo"
              className="w-11 h-11 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-400 shrink-0" />
                <h1 className="text-base font-bold text-white tracking-wide">
                  C.L.A.S.S. Database Vault
                </h1>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Restricted Access · Enter password to unlock
              </p>
            </div>
          </div>

          <form onSubmit={handleUnlock} className="p-6 space-y-4">
            {unlockError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {unlockError}
              </div>
            )}

            <div>
              <label
                htmlFor="db-vault-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Database Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="db-vault-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter database vault password"
                  autoFocus
                  required
                  className="w-full rounded-lg border border-slate-300 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={unlocking}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              {unlocking ? 'Verifying...' : 'Unlock Database'}
            </button>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <a
                href="/"
                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to C.L.A.S.S. Portal
              </a>
              <span className="font-mono text-[11px] text-slate-400">AES-256-GCM</span>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Unlocked Standalone Database Viewer
  return (
    <div className="min-h-screen bg-[#F4F6FA] flex flex-col">
      {/* Standalone Header */}
      <header className="sticky top-0 z-20 bg-[#0B1220] text-white border-b border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={ksuLogo}
            alt="Kalinga State University Logo"
            className="w-8 h-8 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold tracking-wide truncate">
                C.L.A.S.S. Database Vault
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-semibold text-emerald-300">
                UNLOCKED
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Encrypted Local SQLite Inspector
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Portal
          </a>
          <button
            type="button"
            onClick={handleLock}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            Lock Vault
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-4">
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Main Split View: Tables List + Data Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Table Sidebar */}
          <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-slate-500" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Tables ({tables.length})
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {tables.map((t) => {
                const active = t.name === selectedTable;
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => {
                      setSelectedTable(t.name);
                      setSearch('');
                    }}
                    className={`w-full flex items-center justify-between px-4 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-50/80 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-mono truncate">
                      <Table2
                        className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`}
                      />
                      <span className="truncate">{t.name}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
                        active ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {t.rowCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Table Content */}
          <div className="lg:col-span-9 bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden min-w-0">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold font-mono text-slate-900">
                  {selectedTable || 'Select a table'}
                </h3>
                <p className="text-xs text-slate-400">
                  Showing {filteredRows.length} of {rows.length} row(s)
                </p>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter rows..."
                    className="w-full rounded-lg border border-slate-200 pl-8 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : 'text-slate-500'}`}
                  />
                  Refresh
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold tracking-wider text-slate-400 uppercase bg-slate-50/50">
                    {columns.map((col) => (
                      <th key={col.name} className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-mono">{col.name}</span>
                        {col.pk && (
                          <span className="ml-1 text-[9px] px-1 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            PK
                          </span>
                        )}
                      </th>
                    ))}
                    {pkColumn && (
                      <th className="px-4 py-2.5 text-right whitespace-nowrap">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredRows.map((row, rIdx) => {
                    const pkValue = pkColumn ? String(row[pkColumn] ?? '') : '';
                    const isProtectedAdmin = selectedTable === 'users' && pkValue === 'USR-001';
                    return (
                      <tr key={rIdx} className="hover:bg-slate-50/70 transition-colors">
                        {columns.map((col) => {
                          const raw = row[col.name];
                          const display =
                            raw === null || raw === undefined
                              ? 'NULL'
                              : col.name === 'password_hash'
                              ? `${String(raw).slice(0, 18)}… (scrypt)`
                              : String(raw);
                          return (
                            <td
                              key={col.name}
                              className={`px-4 py-2.5 whitespace-nowrap max-w-[260px] truncate ${
                                raw === null || raw === undefined
                                  ? 'font-mono text-slate-300 italic'
                                  : 'font-mono text-slate-700'
                              }`}
                              title={
                                col.name === 'password_hash'
                                  ? 'Salted scrypt hash'
                                  : String(raw ?? 'NULL')
                              }
                            >
                              {display}
                            </td>
                          );
                        })}
                        {pkColumn && (
                          <td className="px-4 py-2 text-right whitespace-nowrap">
                            {isProtectedAdmin ? (
                              <span className="text-[11px] text-slate-400 font-medium">
                                Protected
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDelete({
                                    table: selectedTable,
                                    pkCol: pkColumn,
                                    pkValue,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-rose-50/70 hover:border-rose-200 text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                Delete
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={Math.max(columns.length + (pkColumn ? 1 : 0), 1)}
                        className="px-5 py-10 text-center text-xs text-slate-400"
                      >
                        {loading ? 'Loading records...' : 'No matching rows in this table.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Delete Database Record"
        message={
          pendingDelete
            ? `Are you sure you want to permanently delete ${pendingDelete.pkCol} = "${pendingDelete.pkValue}" from table "${pendingDelete.table}"? This cannot be undone.`
            : ''
        }
        confirmLabel="Yes, Delete"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
