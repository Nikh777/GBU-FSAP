import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';

// Faculty Pages
import { FacultyDashboard } from './pages/faculty/FacultyDashboard';
import { LiveSubjectSheetPage } from './pages/faculty/LiveSubjectSheetPage';
import { MyAllocationPage } from './pages/faculty/MyAllocationPage';
import { HelpSupportPage } from './pages/faculty/HelpSupportPage';
import { NotificationsPage } from './pages/faculty/NotificationsPage';
import { ProfilePage } from './pages/faculty/ProfilePage';

// Admin Pages
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { LiveMonitorPage } from './pages/admin/LiveMonitorPage';
import { FacultyManagementPage } from './pages/admin/FacultyManagementPage';
import { SubjectManagementPage } from './pages/admin/SubjectManagementPage';
import { AllocationWindowPage } from './pages/admin/AllocationWindowPage';
import { UnallocatedSubjectsPage } from './pages/admin/UnallocatedSubjectsPage';
import { ManualAllocationPage } from './pages/admin/ManualAllocationPage';
import { ReassignmentPage } from './pages/admin/ReassignmentPage';
import { FinalAllocationPage } from './pages/admin/FinalAllocationPage';
import { ExcelImportExportPage } from './pages/admin/ExcelImportExportPage';
import { SupportTicketsAdminPage } from './pages/admin/SupportTicketsAdminPage';
import { AuditLogsPage } from './pages/admin/AuditLogsPage';
import { SystemSettingsPage } from './pages/admin/SystemSettingsPage';
import { LiveSubjectSheet } from './components/liveSheet/LiveSubjectSheet';

export const App: React.FC = () => {
  return (
    <Routes>
      {/* Public Pages */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage initialMode="SIGN_IN" />} />
      <Route path="/register" element={<LoginPage initialMode="REGISTER" />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      {/* Faculty Routes */}
      <Route path="/faculty" element={<FacultyDashboard />}>
        <Route index element={<Navigate to="/faculty/sheet" replace />} />
        <Route path="sheet" element={<LiveSubjectSheetPage />} />
        <Route path="my-allocation" element={<MyAllocationPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="support" element={<HelpSupportPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      {/* Super Admin Routes */}
      <Route path="/admin" element={<AdminDashboard />}>
        <Route index element={<AdminOverviewPage />} />
        <Route path="monitor" element={<LiveMonitorPage />} />
        <Route path="sheet" element={<div className="space-y-4"><h1 className="text-2xl font-editorial font-bold text-[#1A1A1A]">Subject Sheet Monitor</h1><LiveSubjectSheet isAdminView={true} /></div>} />
        <Route path="faculty" element={<FacultyManagementPage />} />
        <Route path="subjects" element={<SubjectManagementPage />} />
        <Route path="window" element={<AllocationWindowPage />} />
        <Route path="unallocated" element={<UnallocatedSubjectsPage />} />
        <Route path="manual" element={<ManualAllocationPage />} />
        <Route path="reassignment" element={<ReassignmentPage />} />
        <Route path="final" element={<FinalAllocationPage />} />
        <Route path="excel" element={<ExcelImportExportPage />} />
        <Route path="tickets" element={<SupportTicketsAdminPage />} />
        <Route path="audit" element={<AuditLogsPage />} />
        <Route path="settings" element={<SystemSettingsPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
