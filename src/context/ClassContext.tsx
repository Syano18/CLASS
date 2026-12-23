import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ActivityAction,
  Classroom,
  ClassSchedule,
  Faculty,
  IoTDevice,
  LiveRoomState,
  PageId,
  RfidCredential,
  Section,
  SessionLog,
  Subject,
  SystemActivityItem,
  UserAccount,
  UserRole,
} from '../types';

export const FACULTY_ALLOWED_PAGES: PageId[] = ['dashboard', 'live-status', 'schedules'];

export interface CloudServerStatus {
  serverId: string;
  configured: boolean;
  online: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  unsyncedCount: number;
  localServerReachable: boolean;
  localServerLastSeenAt: string | null;
}

export interface FacultyAccountResult {
  userId: string;
  username: string;
  tempPassword: string;
  emailSent: boolean;
  emailError: string | null;
}

interface CurrentUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  mustChangePassword?: boolean;
}

interface ClassContextValue {
  isAuthenticated: boolean;
  currentUser: CurrentUser;
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  login: (username: string, password: string) => Promise<boolean>;
  changePassword: (
    currentPassword: string,
    newUsername: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;

  faculty: Faculty[];
  addFaculty: (item: Omit<Faculty, 'id'> & { id?: string }) => Promise<FacultyAccountResult | null>;
  updateFaculty: (item: Faculty) => void;
  deleteFaculty: (id: string) => void;

  rfidCredentials: RfidCredential[];
  addRfid: (item: Omit<RfidCredential, 'id' | 'registeredDate'>) => void;
  toggleRfidStatus: (id: string) => void;

  classrooms: Classroom[];
  addClassroom: (item: Omit<Classroom, 'id'> & { id?: string }) => void;
  updateClassroom: (item: Classroom) => void;
  deleteClassroom: (id: string) => void;

  subjects: Subject[];
  addSubject: (item: Omit<Subject, 'id'>) => void;
  updateSubject: (item: Subject) => void;
  deleteSubject: (id: string) => void;

  sections: Section[];
  addSection: (item: Omit<Section, 'id'>) => void;
  updateSection: (item: Section) => void;
  deleteSection: (id: string) => void;

  schedules: ClassSchedule[];
  addSchedule: (item: Omit<ClassSchedule, 'id'>) => void;
  updateSchedule: (item: ClassSchedule) => void;
  deleteSchedule: (id: string) => void;

  users: UserAccount[];
  addUser: (
    item: Omit<UserAccount, 'id' | 'username' | 'createdAt'>
  ) => Promise<FacultyAccountResult | null>;
  updateUser: (item: UserAccount & { password?: string }) => void;
  resetUserPassword: (id: string) => Promise<FacultyAccountResult | null>;
  deleteUser: (id: string) => void;

  liveRooms: LiveRoomState[];
  sessionLogs: SessionLog[];
  endRoomSession: (classroom: string) => Promise<void>;
  iotDevices: IoTDevice[];
  addIoTDevice: (item: IoTDevice) => void;
  updateIoTDevice: (item: IoTDevice) => void;
  deleteIoTDevice: (deviceId: string) => void;
  systemActivity: SystemActivityItem[];
  serverStatus: CloudServerStatus;
  triggerCloudSync: () => Promise<void>;
  logActivity: (user: string, action: ActivityAction, module: string, description: string) => void;
  refreshFromServer: () => Promise<void>;
}

const ClassContext = createContext<ClassContextValue | null>(null);

function formatNow(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const yyyy = now.getFullYear();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${mm}/${dd}/${yyyy} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}

function formatTodayDate(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

const AUTH_STORAGE_KEY = 'class_portal_session_v1';

interface StoredSession {
  user: CurrentUser;
  activePage: PageId;
}

function loadStoredSession(): StoredSession | null {
  try {
    const raw = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export const ClassProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSession = loadStoredSession();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(Boolean(initialSession));
  const [activePage, setActivePage] = useState<PageId>(initialSession?.activePage ?? 'dashboard');

  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [rfidCredentials, setRfidCredentials] = useState<RfidCredential[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [schedules, setSchedules] = useState<ClassSchedule[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [liveRooms, setLiveRooms] = useState<LiveRoomState[]>([]);
  const [sessionLogs, setSessionLogs] = useState<SessionLog[]>([]);
  const [iotDevices, setIotDevices] = useState<IoTDevice[]>([]);
  const [systemActivity, setSystemActivity] = useState<SystemActivityItem[]>([]);
  const [serverStatus, setServerStatus] = useState<CloudServerStatus>({
    serverId: 'CEIT-LOCAL-01',
    configured: false,
    online: false,
    syncing: false,
    lastSyncedAt: null,
    lastSyncError: null,
    unsyncedCount: 0,
    localServerReachable: true,
    localServerLastSeenAt: null,
  });

  const [currentUser, setCurrentUser] = useState<CurrentUser>(
    initialSession?.user ?? {
      id: 'USR-001',
      name: 'Administrator',
      email: 'admin@ksu.edu.ph',
      username: 'admin',
      role: 'Administrator',
      mustChangePassword: false,
    }
  );

  const handleSetActivePage = useCallback(
    (page: PageId) => {
      if (currentUser.role === 'Faculty' && !FACULTY_ALLOWED_PAGES.includes(page)) {
        return;
      }
      setActivePage(page);
      try {
        const existing = loadStoredSession();
        if (existing) {
          window.sessionStorage.setItem(
            AUTH_STORAGE_KEY,
            JSON.stringify({ ...existing, activePage: page })
          );
        }
      } catch {
        // Ignore storage errors
      }
    },
    [currentUser.role]
  );

  const refreshFromServer = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.faculty)) setFaculty(data.faculty);
      if (Array.isArray(data.rfidCredentials)) setRfidCredentials(data.rfidCredentials);
      if (Array.isArray(data.classrooms)) setClassrooms(data.classrooms);
      if (Array.isArray(data.liveRooms)) setLiveRooms(data.liveRooms);
      if (Array.isArray(data.subjects)) setSubjects(data.subjects);
      if (Array.isArray(data.sections)) setSections(data.sections);
      if (Array.isArray(data.schedules)) setSchedules(data.schedules);
      if (Array.isArray(data.iotDevices)) setIotDevices(data.iotDevices);
      if (Array.isArray(data.sessionLogs)) setSessionLogs(data.sessionLogs);
      if (Array.isArray(data.users)) setUsers(data.users);
      if (Array.isArray(data.systemActivity)) setSystemActivity(data.systemActivity);
      if (data.serverStatus) setServerStatus(data.serverStatus);
    } catch {
      // Backend not started yet — continue with in-memory fallback
    }
  }, []);

  useEffect(() => {
    refreshFromServer();
  }, [refreshFromServer]);

  // Auto-refresh every 5 seconds while signed in so ESP32 RFID taps & heartbeats appear live
  useEffect(() => {
    if (!isAuthenticated) return;
    const intervalId = window.setInterval(() => {
      refreshFromServer();
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [isAuthenticated, refreshFromServer]);

  const triggerCloudSync = useCallback(async () => {
    try {
      setServerStatus((prev) => ({ ...prev, syncing: true }));
      const res = await fetch('/api/cloud/sync', { method: 'POST' });
      if (res.ok) {
        const status = (await res.json()) as CloudServerStatus;
        setServerStatus(status);
      }
    } catch {
      setServerStatus((prev) => ({ ...prev, syncing: false, online: false }));
    }
  }, []);

  const persistRequest = useCallback(
    (url: string, method: string, body?: unknown) => {
      fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
        .then((res) => {
          if (res.ok) return refreshFromServer();
        })
        .catch(() => {
          // Offline / backend not running — local state already updated optimistically
        });
    },
    [refreshFromServer]
  );

  const logActivity = (user: string, action: ActivityAction, module: string, description: string) => {
    const newItem: SystemActivityItem = {
      id: `ACT-${Date.now()}`,
      dateTime: formatNow(),
      user,
      action,
      module,
      description,
    };
    setSystemActivity((prev) => [newItem, ...prev]);
  };

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      const loggedInUser: CurrentUser = {
        id: data.user.id || 'USR-001',
        name: data.user.name,
        email: data.user.email,
        username: data.user.username,
        role: (data.user.role || 'Administrator') as UserRole,
        mustChangePassword: Boolean(data.user.mustChangePassword),
      };
      setCurrentUser(loggedInUser);
      setIsAuthenticated(true);
      setActivePage('dashboard');
      try {
        window.sessionStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify({ user: loggedInUser, activePage: 'dashboard' })
        );
      } catch {
        // Ignore storage errors
      }
      await refreshFromServer();
      return true;
    } catch {
      return false;
    }
  };

  const changePassword = async (
    currentPassword: string,
    newUsername: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          currentPassword,
          newUsername,
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to update credentials.' };
      }
      const updatedUser: CurrentUser = {
        ...currentUser,
        username: data.username || newUsername.trim().toLowerCase(),
        mustChangePassword: false,
      };
      setCurrentUser(updatedUser);
      try {
        window.sessionStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify({ user: updatedUser, activePage: 'dashboard' })
        );
      } catch {
        // Ignore storage errors
      }
      await refreshFromServer();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not reach the backend server.' };
    }
  };

  const logout = () => {
    setIsAuthenticated(false);
    try {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const addFaculty = async (
    item: Omit<Faculty, 'id'> & { id?: string }
  ): Promise<FacultyAccountResult | null> => {
    const nextNum = String(faculty.length + 1).padStart(3, '0');
    const id = item.id?.trim() || `KSU-FAC-${nextNum}`;
    const record: Faculty = { ...item, id };
    setFaculty((prev) => [...prev, record]);
    logActivity('admin', 'FACULTY ADDED', 'Faculty', `New faculty registered: ${id} (${item.name}).`);

    try {
      const res = await fetch('/api/faculty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });
      if (!res.ok) return null;
      const data = await res.json();
      await refreshFromServer();
      return (data.account as FacultyAccountResult) ?? null;
    } catch {
      return null;
    }
  };

  const updateFaculty = (item: Faculty) => {
    setFaculty((prev) => prev.map((f) => (f.id === item.id ? item : f)));
    logActivity('admin', 'FACULTY UPDATED', 'Faculty', `Faculty info updated for ${item.id} (${item.name}).`);
    persistRequest(`/api/faculty/${encodeURIComponent(item.id)}`, 'PUT', item);
  };

  const deleteFaculty = (id: string) => {
    const target = faculty.find((f) => f.id === id);
    setFaculty((prev) => prev.filter((f) => f.id !== id));
    if (target) {
      logActivity('admin', 'FACULTY UPDATED', 'Faculty', `Deleted faculty record ${id} (${target.name}).`);
    }
    persistRequest(`/api/faculty/${encodeURIComponent(id)}`, 'DELETE');
  };

  const addRfid = (item: Omit<RfidCredential, 'id' | 'registeredDate'>) => {
    const nextNum = String(rfidCredentials.length + 1).padStart(3, '0');
    const id = `RFID-${nextNum}`;
    setRfidCredentials((prev) => [
      ...prev,
      { ...item, id, registeredDate: formatTodayDate() },
    ]);
    logActivity('admin', 'RFID REGISTERED', 'RFID Credentials', `New RFID credential ${id} assigned to ${item.facultyId} (${item.facultyName}).`);
    persistRequest('/api/rfid', 'POST', item);
  };

  const toggleRfidStatus = (id: string) => {
    setRfidCredentials((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const nextStatus = r.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
        logActivity(
          'admin',
          nextStatus === 'INACTIVE' ? 'RFID DEACTIVATED' : 'RFID REGISTERED',
          'RFID Credentials',
          `RFID credential ${r.id} set to ${nextStatus} for ${r.facultyName}.`
        );
        return { ...r, status: nextStatus };
      })
    );
    persistRequest(`/api/rfid/${encodeURIComponent(id)}/toggle`, 'PATCH');
  };

  const addClassroom = (item: Omit<Classroom, 'id'> & { id?: string }) => {
    const nextNum = String(classrooms.length + 1).padStart(3, '0');
    const id = item.id?.trim() || `CLS-${nextNum}`;
    const newClassroom: Classroom = { ...item, id };
    setClassrooms((prev) => [...prev, newClassroom]);
    setLiveRooms((prev) => [
      ...prev,
      {
        classroom: item.roomName,
        iotDeviceId: item.iotDeviceId,
        connection: item.connection,
        status: item.currentStatus,
        faculty: item.currentFaculty,
        subject: item.currentSubject,
        section: item.currentSection,
        startTime: item.lastActivity,
      },
    ]);
    setIotDevices((prev) =>
      prev.map((d) =>
        d.deviceId.toUpperCase() === item.iotDeviceId.toUpperCase()
          ? { ...d, classroom: item.roomName }
          : d
      )
    );
    logActivity('admin', 'CLASSROOM ADDED', 'Classrooms', `Added classroom ${item.roomName} linked to ${item.iotDeviceId}.`);
    persistRequest('/api/classrooms', 'POST', newClassroom);
  };

  const updateClassroom = (item: Classroom) => {
    setClassrooms((prev) => prev.map((c) => (c.id === item.id ? item : c)));
    logActivity('admin', 'CLASSROOM ADDED', 'Classrooms', `Updated classroom ${item.roomName} (${item.id}).`);
    persistRequest(`/api/classrooms/${encodeURIComponent(item.id)}`, 'PUT', item);
  };

  const deleteClassroom = (id: string) => {
    setClassrooms((prev) => prev.filter((c) => c.id !== id));
    persistRequest(`/api/classrooms/${encodeURIComponent(id)}`, 'DELETE');
  };

  const addSubject = (item: Omit<Subject, 'id'>) => {
    const id = `SUB-${Date.now()}`;
    setSubjects((prev) => [...prev, { ...item, id }]);
    logActivity('admin', 'SUBJECT UPDATED', 'Subjects', `Added subject ${item.code} (${item.name}).`);
    persistRequest('/api/subjects', 'POST', item);
  };

  const updateSubject = (item: Subject) => {
    setSubjects((prev) => prev.map((s) => (s.id === item.id ? item : s)));
    logActivity('admin', 'SUBJECT UPDATED', 'Subjects', `Updated subject ${item.code} (${item.name}).`);
    persistRequest(`/api/subjects/${encodeURIComponent(item.id)}`, 'PUT', item);
  };

  const deleteSubject = (id: string) => {
    setSubjects((prev) => prev.filter((s) => s.id !== id));
    persistRequest(`/api/subjects/${encodeURIComponent(id)}`, 'DELETE');
  };

  const addSection = (item: Omit<Section, 'id'>) => {
    const id = `SEC-${Date.now()}`;
    setSections((prev) => [...prev, { ...item, id }]);
    logActivity('admin', 'SECTION UPDATED', 'Sections', `Added section ${item.name}.`);
    persistRequest('/api/sections', 'POST', item);
  };

  const updateSection = (item: Section) => {
    setSections((prev) => prev.map((s) => (s.id === item.id ? item : s)));
    logActivity('admin', 'SECTION UPDATED', 'Sections', `Updated section ${item.name}.`);
    persistRequest(`/api/sections/${encodeURIComponent(item.id)}`, 'PUT', item);
  };

  const deleteSection = (id: string) => {
    setSections((prev) => prev.filter((s) => s.id !== id));
    persistRequest(`/api/sections/${encodeURIComponent(id)}`, 'DELETE');
  };

  const addSchedule = (item: Omit<ClassSchedule, 'id'>) => {
    const id = `SCH-${Date.now()}`;
    setSchedules((prev) => [...prev, { ...item, id }]);
    logActivity('admin', 'SCHEDULE ADDED', 'Class Schedules', `New class schedule added for ${item.facultyName} (${item.subjectName}).`);
    persistRequest('/api/schedules', 'POST', item);
  };

  const updateSchedule = (item: ClassSchedule) => {
    setSchedules((prev) => prev.map((s) => (s.id === item.id ? item : s)));
    logActivity('admin', 'SCHEDULE ADDED', 'Class Schedules', `Class schedule updated for ${item.facultyName} (${item.subjectName}).`);
    persistRequest(`/api/schedules/${encodeURIComponent(item.id)}`, 'PUT', item);
  };

  const deleteSchedule = (id: string) => {
    setSchedules((prev) => prev.filter((s) => s.id !== id));
    persistRequest(`/api/schedules/${encodeURIComponent(id)}`, 'DELETE');
  };

  const addUser = async (
    item: Omit<UserAccount, 'id' | 'username' | 'createdAt'>
  ): Promise<FacultyAccountResult | null> => {
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      if (!res.ok) return null;
      const data = await res.json();
      await refreshFromServer();
      return (data.account as FacultyAccountResult) ?? null;
    } catch {
      return null;
    }
  };

  const updateUser = (item: UserAccount & { password?: string }) => {
    const { password: _pwd, ...publicUser } = item;
    setUsers((prev) => prev.map((u) => (u.id === item.id ? publicUser : u)));
    logActivity('admin', 'USER UPDATED', 'Users', `Updated user account ${item.id} (${item.username}).`);
    persistRequest(`/api/users/${encodeURIComponent(item.id)}`, 'PUT', item);
  };

  const resetUserPassword = async (id: string): Promise<FacultyAccountResult | null> => {
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(id)}/reset-password`, {
        method: 'POST',
      });
      if (!res.ok) return null;
      const data = await res.json();
      await refreshFromServer();
      return (data.account as FacultyAccountResult) ?? null;
    } catch {
      return null;
    }
  };

  const deleteUser = (id: string) => {
    const target = users.find((u) => u.id === id);
    setUsers((prev) => prev.filter((u) => u.id !== id));
    if (target) {
      logActivity('admin', 'USER UPDATED', 'Users', `Deleted user account ${id} (${target.username}).`);
    }
    persistRequest(`/api/users/${encodeURIComponent(id)}`, 'DELETE');
  };

  const endRoomSession = async (classroom: string) => {
    try {
      const res = await fetch('/api/sessions/end-room', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classroom }),
      });
      if (res.ok) {
        await refreshFromServer();
      }
    } catch {
      // Ignore network error
    }
  };

  const addIoTDevice = (item: IoTDevice) => {
    setIotDevices((prev) => [...prev, item]);
    logActivity('admin', 'DEVICE ONLINE', 'IoT Devices', `Registered ESP32 device ${item.deviceId} (${item.macAddress}) for ${item.classroom}.`);
    persistRequest('/api/iot-devices', 'POST', item);
  };

  const updateIoTDevice = (item: IoTDevice) => {
    setIotDevices((prev) => prev.map((d) => (d.deviceId === item.deviceId ? item : d)));
    logActivity('admin', 'DEVICE ONLINE', 'IoT Devices', `Updated IoT device ${item.deviceId} (${item.classroom}).`);
    persistRequest(`/api/iot-devices/${encodeURIComponent(item.deviceId)}`, 'PUT', item);
  };

  const deleteIoTDevice = (deviceId: string) => {
    setIotDevices((prev) => prev.filter((d) => d.deviceId !== deviceId));
    logActivity('admin', 'DEVICE ONLINE', 'IoT Devices', `Deleted IoT device ${deviceId}.`);
    persistRequest(`/api/iot-devices/${encodeURIComponent(deviceId)}`, 'DELETE');
  };

  return (
    <ClassContext.Provider
      value={{
        isAuthenticated,
        currentUser,
        activePage,
        setActivePage: handleSetActivePage,
        login,
        changePassword,
        logout,
        faculty,
        addFaculty,
        updateFaculty,
        deleteFaculty,
        rfidCredentials,
        addRfid,
        toggleRfidStatus,
        classrooms,
        addClassroom,
        updateClassroom,
        deleteClassroom,
        subjects,
        addSubject,
        updateSubject,
        deleteSubject,
        sections,
        addSection,
        updateSection,
        deleteSection,
        schedules,
        addSchedule,
        updateSchedule,
        deleteSchedule,
        users,
        addUser,
        updateUser,
        resetUserPassword,
        deleteUser,
        liveRooms,
        sessionLogs,
        endRoomSession,
        iotDevices,
        addIoTDevice,
        updateIoTDevice,
        deleteIoTDevice,
        systemActivity,
        serverStatus,
        triggerCloudSync,
        logActivity,
        refreshFromServer,
      }}
    >
      {children}
    </ClassContext.Provider>
  );
};

export function useClassContext() {
  const ctx = useContext(ClassContext);
  if (!ctx) throw new Error('useClassContext must be used inside ClassProvider');
  return ctx;
}
