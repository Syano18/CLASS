import React from 'react';
import { ClassProvider, useClassContext } from './context/ClassContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { ForcePasswordChangePage } from './pages/ForcePasswordChangePage';
import { DashboardPage } from './pages/DashboardPage';
import { LiveClassroomStatusPage } from './pages/LiveClassroomStatusPage';
import { SessionLogsPage } from './pages/SessionLogsPage';
import { FacultyPage } from './pages/FacultyPage';
import { RfidCredentialsPage } from './pages/RfidCredentialsPage';
import { ClassroomsPage } from './pages/ClassroomsPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { SectionsPage } from './pages/SectionsPage';
import { ClassSchedulesPage } from './pages/ClassSchedulesPage';
import { IoTDevicesPage } from './pages/IoTDevicesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SystemActivityPage } from './pages/SystemActivityPage';
import { UsersPage } from './pages/UsersPage';
import { DatabaseViewerPage } from './pages/DatabaseViewerPage';

const AppContent: React.FC = () => {
  const { isAuthenticated, currentUser, activePage } = useClassContext();
  const isStandaloneDatabaseRoute =
    typeof window !== 'undefined' &&
    /^\/database\/?$/i.test(window.location.pathname);

  if (isStandaloneDatabaseRoute) {
    return <DatabaseViewerPage />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  if (currentUser.mustChangePassword) {
    return <ForcePasswordChangePage />;
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'live-status':
        return <LiveClassroomStatusPage />;
      case 'session-logs':
        return <SessionLogsPage />;
      case 'faculty':
        return <FacultyPage />;
      case 'rfid':
        return <RfidCredentialsPage />;
      case 'classrooms':
        return <ClassroomsPage />;
      case 'subjects':
        return <SubjectsPage />;
      case 'sections':
        return <SectionsPage />;
      case 'schedules':
        return <ClassSchedulesPage />;
      case 'iot-devices':
        return <IoTDevicesPage />;
      case 'reports':
        return <ReportsPage />;
      case 'system-activity':
        return <SystemActivityPage />;
      case 'users':
        return <UsersPage />;
      default:
        return <DashboardPage />;
    }
  };

  return <Layout>{renderPage()}</Layout>;
};

export function App() {
  return (
    <ClassProvider>
      <AppContent />
    </ClassProvider>
  );
}

export default App;
