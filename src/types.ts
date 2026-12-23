export type PageId =
  | 'dashboard'
  | 'live-status'
  | 'session-logs'
  | 'faculty'
  | 'rfid'
  | 'classrooms'
  | 'subjects'
  | 'sections'
  | 'schedules'
  | 'iot-devices'
  | 'reports'
  | 'system-activity'
  | 'users'
  | 'database';

export interface Faculty {
  id: string;
  name: string;
  department: string;
  email: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface RfidCredential {
  id: string;
  facultyId: string;
  facultyName: string;
  cardUid: string;
  status: 'ACTIVE' | 'INACTIVE';
  registeredDate: string;
}

export interface Classroom {
  id: string;
  roomName: string;
  building: string;
  roomNumber: string;
  classroomType: string;
  iotDeviceId: string;
  connection: 'CONNECTED' | 'OFFLINE' | 'WARNING';
  currentStatus: 'ACTIVE' | 'AVAILABLE' | 'SCHEDULED';
  currentFaculty?: string;
  currentSubject?: string;
  currentSection?: string;
  lastActivity?: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  department: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface Section {
  id: string;
  name: string;
  program: string;
  yearLevel: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface ClassSchedule {
  id: string;
  facultyName: string;
  subjectName: string;
  sectionName: string;
  classroom: string;
  day: string;
  timeSlot: string;
}

export interface SessionLog {
  id: string;
  date: string;
  timeIn: string;
  timeOut: string | null;
  faculty: string;
  classroom: string;
  subject: string;
  section: string;
  status: 'ACTIVE' | 'COMPLETED' | 'SCHEDULED';
}

export interface LiveRoomState {
  classroom: string;
  iotDeviceId: string;
  connection: 'CONNECTED' | 'OFFLINE' | 'WARNING';
  status: 'ACTIVE' | 'AVAILABLE' | 'SCHEDULED';
  faculty?: string;
  subject?: string;
  section?: string;
  startTime?: string;
}

export interface IoTDevice {
  deviceId: string;
  macAddress: string;
  classroom: string;
  deviceType: string;
  networkStatus: 'CONNECTED' | 'OFFLINE' | 'WARNING';
  lastCommSeconds: number;
  firmware: string;
  rssi: number;
}

export type UserRole = 'Administrator' | 'Department Staff' | 'Faculty' | 'Viewer';

export interface UserAccount {
  id: string;
  fullName: string;
  username: string;
  email: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export type ActivityAction =
  | 'SESSION CREATED'
  | 'SESSION COMPLETED'
  | 'FACULTY UPDATED'
  | 'FACULTY ADDED'
  | 'RFID REGISTERED'
  | 'RFID DEACTIVATED'
  | 'SCHEDULE ADDED'
  | 'DEVICE ONLINE'
  | 'CLASSROOM ADDED'
  | 'SUBJECT UPDATED'
  | 'SECTION UPDATED'
  | 'USER ADDED'
  | 'USER UPDATED';

export interface SystemActivityItem {
  id: string;
  dateTime: string;
  user: string;
  action: ActivityAction;
  module: string;
  description: string;
}
