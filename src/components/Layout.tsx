import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarClock,
  Cloud,
  CloudOff,
  Cpu,
  CreditCard,
  DoorOpen,
  FileBarChart2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  RefreshCw,
  Server,
  UserCog,
  Users,
  Layers,
  X,
} from 'lucide-react';
import { FACULTY_ALLOWED_PAGES, useClassContext } from '../context/ClassContext';
import { PageId } from '../types';
import ksuLogo from '../assets/ksu-logo.png';

interface NavGroup {
  label: string;
  items: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'live-status', label: 'Live Classroom Status', icon: Radio },
    ],
  },
  {
    label: 'MONITORING',
    items: [
      { id: 'session-logs', label: 'Session Logs', icon: History },
    ],
  },
  {
    label: 'MANAGEMENT',
    items: [
      { id: 'faculty', label: 'Faculty', icon: Users },
      { id: 'rfid', label: 'RFID Credentials', icon: CreditCard },
      { id: 'classrooms', label: 'Classrooms', icon: DoorOpen },
      { id: 'subjects', label: 'Subjects', icon: BookOpen },
      { id: 'sections', label: 'Sections', icon: Layers },
      { id: 'schedules', label: 'Class Schedules', icon: CalendarClock },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { id: 'iot-devices', label: 'IoT Devices', icon: Cpu },
      { id: 'reports', label: 'Reports', icon: FileBarChart2 },
      { id: 'system-activity', label: 'System Activity', icon: Activity },
      { id: 'users', label: 'Users', icon: UserCog },
    ],
  },
];

const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Dashboard',
  'live-status': 'Live Classroom Status',
  'session-logs': 'Session Logs',
  faculty: 'Faculty',
  rfid: 'RFID Credentials',
  classrooms: 'Classrooms',
  subjects: 'Subjects',
  sections: 'Sections',
  schedules: 'Class Schedules',
  'iot-devices': 'IoT Devices',
  reports: 'Reports',
  'system-activity': 'System Activity',
  users: 'User Accounts',
  database: 'Database Viewer',
};

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activePage,
    setActivePage,
    currentUser,
    logout,
    iotDevices,
    systemActivity,
    serverStatus,
    triggerCloudSync,
  } = useClassContext();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('class_read_notif_ids_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [serverPopoverOpen, setServerPopoverOpen] = useState(false);
  const [manualSyncing, setManualSyncing] = useState(false);
  const serverRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const recentNotifs = systemActivity.slice(0, 10);
  const readSet = new Set(readNotifIds);
  const unreadCount = recentNotifs.filter((item) => !readSet.has(item.id)).length;

  const markAllNotificationsRead = () => {
    if (recentNotifs.length === 0) return;
    const nextIds = Array.from(new Set([...readNotifIds, ...recentNotifs.map((i) => i.id)])).slice(-200);
    setReadNotifIds(nextIds);
    try {
      window.localStorage.setItem('class_read_notif_ids_v1', JSON.stringify(nextIds));
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    if (!serverPopoverOpen && !notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (serverRef.current && !serverRef.current.contains(target)) {
        setServerPopoverOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [serverPopoverOpen, notifOpen]);

  const handleSyncNow = async () => {
    if (manualSyncing || serverStatus.syncing) return;
    setManualSyncing(true);
    try {
      await triggerCloudSync();
    } finally {
      setManualSyncing(false);
    }
  };

  const formattedLastSynced = (() => {
    if (!serverStatus.lastSyncedAt) return 'Never';
    const d = new Date(serverStatus.lastSyncedAt);
    if (Number.isNaN(d.getTime())) return serverStatus.lastSyncedAt;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  })();

  const formattedLastHeartbeat = (() => {
    if (!serverStatus.localServerLastSeenAt) return 'Never';
    const d = new Date(serverStatus.localServerLastSeenAt);
    if (Number.isNaN(d.getTime())) return serverStatus.localServerLastSeenAt;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  })();

  const isCloudSyncing = manualSyncing || serverStatus.syncing;

  const onlineDevices = iotDevices.filter((d) => d.networkStatus === 'CONNECTED').length;
  const totalDevices = iotDevices.length;
  const isFaculty = currentUser.role === 'Faculty';

  const visibleNavGroups = isFaculty
    ? NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => FACULTY_ALLOWED_PAGES.includes(item.id)),
    })).filter((group) => group.items.length > 0)
    : NAV_GROUPS;

  const handleSelectPage = (id: PageId) => {
    setActivePage(id);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] print:bg-white print:block">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden print:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen shrink-0 bg-[#0B1220] text-slate-300 flex flex-col border-r border-slate-800/80 transition-all duration-200 w-[248px] print:hidden ${sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-[248px]'
          } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div
          className={`flex items-center border-b border-slate-800/80 py-4 ${sidebarCollapsed ? 'lg:justify-center lg:px-2 px-4 justify-between' : 'justify-between px-4'
            }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={ksuLogo}
              alt="Kalinga State University Logo"
              className="w-10 h-10 object-contain shrink-0 drop-shadow-sm"
            />
            <div
              className={`min-w-0 flex flex-col justify-center pt-1 ${sidebarCollapsed ? 'lg:hidden' : ''}`}
              title="C.L.A.S.S - Centralized Lock and Access Scheduling System"
            >
              <div className="text-base font-bold leading-none tracking-wider text-white truncate">
                C.L.A.S.S
              </div>
              <div className="text-[10px] leading-tight text-slate-400 mt-1">
                Centralized Lock and Access Scheduling System
              </div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className={`flex-1 overflow-y-auto py-4 space-y-5 ${sidebarCollapsed ? 'lg:px-2 px-3' : 'px-3'}`}>
          {visibleNavGroups.map((group, groupIdx) => (
            <div key={group.label}>
              <div
                className={`px-2.5 mb-2 text-[10px] font-semibold tracking-widest text-slate-500 uppercase ${sidebarCollapsed ? 'lg:hidden' : ''
                  }`}
              >
                {group.label}
              </div>
              {sidebarCollapsed && groupIdx > 0 && (
                <div className="hidden lg:block mx-2 mb-3 border-t border-slate-800/80" />
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectPage(item.id)}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer text-left ${sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                        } ${active
                          ? 'bg-blue-600/20 text-blue-400 border border-blue-500/25'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                        }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-500'}`} />
                      <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-800/80">
          <div
            className={`flex items-center gap-2 px-1.5 py-1 ${sidebarCollapsed ? 'lg:flex-col lg:justify-center lg:px-0 justify-between' : 'justify-between'
              }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                title={sidebarCollapsed ? `${currentUser.name} (${currentUser.role})` : undefined}
                className="w-8 h-8 rounded-full bg-[#2563EB] text-white font-semibold text-xs flex items-center justify-center shrink-0"
              >
                {currentUser.name.charAt(0).toUpperCase()}
              </div>
              <div className={`min-w-0 leading-tight ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <div className="text-xs font-semibold text-white truncate">{currentUser.name}</div>
                <div className="text-[11px] text-slate-400 truncate">{currentUser.role}</div>
              </div>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <div
            className="mt-2 pt-2 border-t border-slate-800/70 flex items-center justify-center text-[10px] font-mono text-slate-500"
            title="Version 1.0.0"
          >
            <span>v1.0.0</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200/80 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-5 h-5" />
              ) : (
                <PanelLeftClose className="w-5 h-5" />
              )}
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Local Server Reachability / Cloud Sync Status (Admin/Staff only) */}
            {!isFaculty && (
              <div ref={serverRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setServerPopoverOpen((prev) => !prev);
                    setNotifOpen(false);
                  }}
                  className={`hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${!serverStatus.configured
                    ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    : serverStatus.localServerReachable && serverStatus.online
                      ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100/70'
                      : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100/70'
                    }`}
                  title="Local campus server reachability & cloud sync status"
                >
                  {!serverStatus.configured ? (
                    <Server className="w-3.5 h-3.5 text-slate-500" />
                  ) : serverStatus.localServerReachable && serverStatus.online ? (
                    <Cloud className="w-3.5 h-3.5 text-blue-600" />
                  ) : (
                    <CloudOff className="w-3.5 h-3.5 text-amber-600" />
                  )}
                  <span>
                    {!serverStatus.configured
                      ? 'Local Mode'
                      : serverStatus.localServerReachable && serverStatus.online
                        ? 'Local Server: Reachable'
                        : 'Local Server: Unreachable'}
                  </span>
                </button>

                {serverPopoverOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white shadow-xl border border-slate-200 overflow-hidden z-30">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Server className="w-4 h-4 text-slate-600" />
                        <span className="text-xs font-bold text-slate-900">Cloud Sync</span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${!serverStatus.configured
                          ? 'bg-slate-100 text-slate-600 border border-slate-200'
                          : serverStatus.online
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${!serverStatus.configured
                            ? 'bg-slate-400'
                            : serverStatus.online
                              ? 'bg-emerald-500 animate-pulse'
                              : 'bg-amber-500'
                            }`}
                        />
                        {!serverStatus.configured
                          ? 'LOCAL ONLY'
                          : serverStatus.online
                            ? 'ONLINE'
                            : 'OFFLINE'}
                      </span>
                    </div>

                    <div className="px-4 py-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Server Node</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {serverStatus.serverId}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Local Server</span>
                        <span
                          className={`font-semibold ${serverStatus.localServerReachable
                            ? 'text-emerald-600'
                            : 'text-amber-600'
                            }`}
                        >
                          {serverStatus.localServerReachable ? 'Reachable' : 'Unreachable'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Cloud</span>
                        <span
                          className={`font-semibold ${!serverStatus.configured
                            ? 'text-slate-500'
                            : serverStatus.online
                              ? 'text-emerald-600'
                              : 'text-amber-600'
                            }`}
                        >
                          {!serverStatus.configured
                            ? 'Not Configured'
                            : serverStatus.online
                              ? 'Connected'
                              : 'Disconnected'}
                        </span>
                      </div>
                      {serverStatus.configured && (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Last Heartbeat</span>
                          <span className="font-mono text-slate-700">{formattedLastHeartbeat}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Last Synced</span>
                        <span className="font-mono text-slate-700">{formattedLastSynced}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Pending Queue</span>
                        <span className="font-mono text-slate-700">
                          {serverStatus.unsyncedCount} {serverStatus.unsyncedCount === 1 ? 'record' : 'records'}
                        </span>
                      </div>
                      {serverStatus.configured && serverStatus.lastSyncError && (
                        <div className="pt-1.5 mt-1.5 border-t border-slate-100 text-[11px] text-amber-700 bg-amber-50/70 rounded-lg p-2 break-words">
                          {serverStatus.lastSyncError}
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        {!serverStatus.configured
                          ? 'Cloud sync not configured'
                          : serverStatus.online
                            ? 'ESP32 logs syncing to cloud'
                            : 'ESP32 running in local LAN mode'}
                      </span>
                      {serverStatus.configured && (
                        <button
                          type="button"
                          onClick={handleSyncNow}
                          disabled={isCloudSyncing}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${isCloudSyncing ? 'animate-spin' : ''}`} />
                          {isCloudSyncing ? 'Syncing...' : serverStatus.online ? 'Sync Now' : 'Retry Sync'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!isFaculty && (
              <button
                onClick={() => setActivePage('iot-devices')}
                className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold hover:bg-emerald-100/70 transition-colors cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  {onlineDevices} / {totalDevices} Devices Online
                </span>
              </button>
            )}

            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !notifOpen;
                  setNotifOpen(nextOpen);
                  setServerPopoverOpen(false);
                  if (nextOpen) {
                    markAllNotificationsRead();
                  }
                }}
                className="relative p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white shadow-xl border border-slate-200 overflow-hidden z-30">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">Recent System Alerts</span>
                    {!isFaculty && (
                      <button
                        onClick={() => {
                          setNotifOpen(false);
                          setActivePage('system-activity');
                        }}
                        className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {recentNotifs.slice(0, 5).map((item) => (
                      <div key={item.id} className="px-4 py-2.5 text-xs">
                        <div className="font-semibold text-slate-800">{item.action}</div>
                        <div className="text-slate-500 mt-0.5">{item.description}</div>
                        <div className="text-[10px] font-mono text-slate-400 mt-1">{item.dateTime}</div>
                      </div>
                    ))}
                    {recentNotifs.length === 0 && (
                      <div className="px-4 py-6 text-center text-xs text-slate-400">
                        No notifications yet.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Local Server Unreachable Banner (Admin/Staff only) */}
        {!isFaculty && serverStatus.configured && !serverStatus.localServerReachable && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Local Campus Server ({serverStatus.serverId}) is currently unreachable.</strong>{' '}
                Information you add or edit will be saved and will automatically sync once the local server reconnects.
              </span>
            </div>
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={isCloudSyncing}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-100 hover:bg-amber-200/80 text-amber-900 font-semibold shrink-0 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${isCloudSyncing ? 'animate-spin' : ''}`} />
              {isCloudSyncing ? 'Checking...' : 'Recheck'}
            </button>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 w-full print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
};
