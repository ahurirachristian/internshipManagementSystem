import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './components/LoginPage';
import RegisterPage from './components/RegisterPage';
import ForgotPasswordPage from './components/ForgotPasswordPage';
import ResetPasswordPage from './components/ResetPasswordPage';
import ChangePasswordPage from './components/ChangePasswordPage';
import StudentOverviewPage from './pages/student/StudentOverviewPage';
import StudentLearningInstitutionPage from './pages/student/StudentLearningInstitutionPage';
import StudentCompaniesPage from './pages/student/StudentCompaniesPage';
import StudentIndustrialSupervisorPage from './pages/student/StudentIndustrialSupervisorPage';
import StudentUniversitySupervisorPage from './pages/student/StudentUniversitySupervisorPage';
import StudentOpportunitiesPage from './pages/student/StudentOpportunitiesPage';
import StudentVacanciesPage from './pages/student/StudentVacanciesPage';
import StudentSettingsPage from './pages/student/StudentSettingsPage';
import StudentProfile from './components/StudentProfile';
import DayDiariesPage from './components/dashboards/DayDiariesPage';
import UniversityDashboard from './components/dashboards/UniversityDashboard';
import CompanyDashboard from './components/dashboards/CompanyDashboard';
import IndustrialSupervisorDashboard from './components/dashboards/IndustrialSupervisorDashboard';
import AdminDashboard from './components/dashboards/AdminDashboard';
import AdminUsersPage from './components/dashboards/AdminUsersPage';
import AdminStudentArea from './components/dashboards/AdminStudentArea';
import AuditLogs from './components/dashboards/AuditLogs';
import OpportunityInbox from './components/dashboards/OpportunityInbox';
import OfferInbox from './components/dashboards/OfferInbox';
import CompanyProfilePage from './components/dashboards/CompanyProfilePage';
import CompanyPage from './components/CompanyPage';
import UniversitiesManagement from './components/UniversitiesManagement';
import PlacementMatching from './components/PlacementMatching';
import FileManagement from './components/FileManagement';
import UniversityStudents from './components/UniversityStudents';
import SchoolsManagement from './components/dashboards/SchoolsManagement';
import DepartmentsManagement from './components/dashboards/DepartmentsManagement';
import ProgrammesManagement from './components/dashboards/ProgrammesManagement';
import AcademicUnitsManagement from './components/dashboards/AcademicUnitsManagement';
import CourseManagement from './components/dashboards/CourseManagement';
import StaffManagement from './components/dashboards/StaffManagement';
import UnitCoursesManagement from './components/dashboards/UnitCoursesManagement';
import RequestRolePage from './components/dashboards/RequestRolePage';
import AdminRoleRequestsPage from './components/dashboards/AdminRoleRequestsPage';
import UniversityPeoplePage from './components/dashboards/UniversityPeoplePage';
import UniversityPlacementsPage from './components/dashboards/UniversityPlacementsPage';
import DashboardLayout from './components/DashboardLayout';
import './App.css';

function CompanyManagement() {
  return (
    <DashboardLayout title="Company Management" subtitle="Manage companies and their details from the backend">
      <CompanyPage />
    </DashboardLayout>
  );
}

function PlacementsPage() {
  return (
    <DashboardLayout title="Placement & Supervisor Management" subtitle="Assign and evaluate student placements">
      <PlacementMatching />
    </DashboardLayout>
  );
}

function UniversityStudentsPage() {
  return (
    <DashboardLayout title="Students" subtitle="Manage students by school/department">
      <UniversityStudents />
    </DashboardLayout>
  );
}

function UniversitiesPage() {
  return (
    <DashboardLayout title="University Management" subtitle="Manage registered universities">
      <UniversitiesManagement />
    </DashboardLayout>
  );
}

function SchoolsPage() {
  return (
    <DashboardLayout title="Schools Management" subtitle="Manage colleges, schools and directorates">
      <SchoolsManagement />
    </DashboardLayout>
  );
}

function DepartmentsPage() {
  return (
    <DashboardLayout title="Departments Management" subtitle="Manage departments within schools">
      <DepartmentsManagement />
    </DashboardLayout>
  );
}

function ProgrammesPage() {
  return (
    <DashboardLayout title="Programmes Management" subtitle="Manage academic programmes">
      <ProgrammesManagement />
    </DashboardLayout>
  );
}

function AcademicUnitsPage() {
  return (
    <DashboardLayout title="Academic Units Management" subtitle="Manage colleges, schools and directorates as academic units">
      <AcademicUnitsManagement />
    </DashboardLayout>
  );
}

function CoursesPage() {
  return (
    <DashboardLayout title="Course Management" subtitle="Manage academic courses offered by the university">
      <CourseManagement />
    </DashboardLayout>
  );
}

function StaffPage() {
  return (
    <DashboardLayout title="Staff Management" subtitle="Manage university supervisors and staff">
      <StaffManagement />
    </DashboardLayout>
  );
}

function UnitCoursesPage() {
  return (
    <DashboardLayout title="Unit Courses" subtitle="Courses offered under each academic unit">
      <UnitCoursesManagement />
    </DashboardLayout>
  );
}

function AppRoutes() {
  const { user, loading, homeFor } = useAuth();

  if (loading) {
    return (
      <div className="page-shell">
        <div className="status-message">Loading...</div>
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to={homeFor(user.role)} replace /> : <LoginPage />}
      />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route
        path="/university/people"
        element={
          <ProtectedRoute roles={["SUPERVISOR", "ADMIN"]}>
            <UniversityPeoplePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/request-role"
        element={
          <ProtectedRoute roles={["STUDENT", "SUPERVISOR", "COMPANY"]}>
            <RequestRolePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/role-requests"
        element={
          <ProtectedRoute roles={["ADMIN"]}>
            <AdminRoleRequestsPage />
          </ProtectedRoute>
        }
      />
      <Route path="/student/dashboard" element={<ProtectedRoute roles={["STUDENT"]}><StudentOverviewPage /></ProtectedRoute>} />
      <Route path="/student/profile" element={<ProtectedRoute roles={["STUDENT"]}><StudentProfile defaultEditing={false} /></ProtectedRoute>} />
      <Route path="/student/profile/edit" element={<ProtectedRoute roles={["STUDENT"]}><StudentProfile defaultEditing /></ProtectedRoute>} />
      <Route path="/student/learning-institution" element={<ProtectedRoute roles={["STUDENT"]}><StudentLearningInstitutionPage /></ProtectedRoute>} />
      <Route path="/student/vacancies" element={<ProtectedRoute roles={["STUDENT"]}><StudentVacanciesPage /></ProtectedRoute>} />
      <Route path="/student/companies" element={<ProtectedRoute roles={["STUDENT"]}><StudentCompaniesPage /></ProtectedRoute>} />
      <Route path="/student/industrial-supervisor" element={<ProtectedRoute roles={["STUDENT"]}><StudentIndustrialSupervisorPage /></ProtectedRoute>} />
      <Route path="/student/university-supervisor" element={<ProtectedRoute roles={["STUDENT"]}><StudentUniversitySupervisorPage /></ProtectedRoute>} />
      <Route path="/student/opportunities" element={<ProtectedRoute roles={["STUDENT"]}><StudentOpportunitiesPage /></ProtectedRoute>} />
      <Route path="/student/settings" element={<ProtectedRoute roles={["STUDENT"]}><StudentSettingsPage /></ProtectedRoute>} />
      <Route path="/student/day-diaries" element={<ProtectedRoute roles={["STUDENT"]}><DayDiariesPage /></ProtectedRoute>} />
      <Route
        path="/university/dashboard"
        element={
          <ProtectedRoute roles={["ADMIN", "SUPERVISOR"]}>
            <UniversityDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/opportunities"
        element={
          <ProtectedRoute roles={["SUPERVISOR", "ADMIN"]}>
            {user?.role === 'ADMIN'
              ? <Navigate to="/admin/opportunities" replace />
              : <OfferInbox />}
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/placements"
        element={
          <ProtectedRoute roles={["ADMIN", "SUPERVISOR"]}>
            <UniversityPlacementsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/students"
        element={
          <ProtectedRoute roles={["ADMIN", "SUPERVISOR"]}>
            <UniversityStudentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/dashboard"
        element={
          <ProtectedRoute roles={["ADMIN", "COMPANY"]}>
            <CompanyDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/industrial/dashboard"
        element={
          <ProtectedRoute roles={["ADMIN", "INDUSTRIAL_SUPERVISOR"]}>
            <IndustrialSupervisorDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company"
        element={
          <ProtectedRoute roles={['ADMIN', 'SUPERVISOR']}>
            <CompanyManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/:id"
        element={
          <ProtectedRoute roles={['ADMIN', 'SUPERVISOR', 'COMPANY']}>
            <CompanyProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute role="ADMIN">
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/students"
        element={
          <ProtectedRoute role="ADMIN">
            <AdminStudentArea />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/users"
        element={
          <ProtectedRoute role="ADMIN">
            <AdminUsersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/audit-logs"
        element={
          <ProtectedRoute role="ADMIN">
            <AuditLogs />
          </ProtectedRoute>
        }
      />
      {/* S4.3: the target of the S2.2 OPPORTUNITY_* notification links. */}
      <Route
        path="/admin/opportunities"
        element={
          <ProtectedRoute role="ADMIN">
            <OpportunityInbox />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/universities"
        element={
          <ProtectedRoute role="ADMIN">
            <UniversitiesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/schools"
        element={
          <ProtectedRoute role="SUPERVISOR">
            <SchoolsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/departments"
        element={
          <ProtectedRoute role="SUPERVISOR">
            <DepartmentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/programmes"
        element={
          <ProtectedRoute role="SUPERVISOR">
            <ProgrammesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/academic-units"
        element={
          <ProtectedRoute role="SUPERVISOR">
            <AcademicUnitsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/courses"
        element={
          <ProtectedRoute role="SUPERVISOR">
            <CoursesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/staff"
        element={
          <ProtectedRoute role="SUPERVISOR">
            <StaffPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/university/unit-courses"
        element={
          <ProtectedRoute role="SUPERVISOR">
            <UnitCoursesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/placements"
        element={
          <ProtectedRoute role="ADMIN">
            <PlacementsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/file-management"
        element={
          <ProtectedRoute roles={['ADMIN', 'SUPERVISOR', 'INDUSTRIAL_SUPERVISOR', 'STUDENT', 'COMPANY']}>
            <FileManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/"
        element={<Navigate to={user ? homeFor(user.role) : '/login'} replace />}
      />
      <Route
        path="*"
        element={<Navigate to={user ? homeFor(user.role) : '/login'} replace />}
      />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <AppRoutes />
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;


