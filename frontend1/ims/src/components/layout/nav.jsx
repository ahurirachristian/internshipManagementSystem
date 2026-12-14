import {
  Shield,
  GraduationCap,
  Building2,
  LayoutDashboard,
  RectangleHorizontal,
  University,
  Users,
  ListChecks,
  BookOpen,
  FolderOpen,
  IdCard,
  BookMarked,
  ShieldCheck,
} from 'lucide-react';

export const ROLE_LABELS = {
  ADMIN: 'Admin',
  STUDENT: 'Student',
  COMPANY: 'Company',
  SUPERVISOR: 'Supervisor',
  INDUSTRIAL_SUPERVISOR: 'Field Supervisor',
};

export const NAV_GROUPS = [
  {
    label: 'Main',
    links: [
      { to: '/admin/dashboard', icon: Shield, label: 'Admin Dashboard', roles: ['ADMIN'] },
      { to: '/student/dashboard', icon: GraduationCap, label: 'Student Area', roles: ['ADMIN', 'STUDENT'] },
      { to: '/student/profile', icon: IdCard, label: 'Student Profile', roles: ['STUDENT'] },
      { to: '/student/day-diaries', icon: BookMarked, label: 'Day Diaries', roles: ['STUDENT'] },
      { to: '/company/dashboard', icon: Building2, label: 'Company Area', roles: ['ADMIN', 'COMPANY'] },
      { to: '/industrial/dashboard', icon: Building2, label: 'Field Supervisor Area', roles: ['ADMIN', 'INDUSTRIAL_SUPERVISOR'] },
      { to: '/university/dashboard', icon: LayoutDashboard, label: 'University Dashboard', roles: ['ADMIN', 'SUPERVISOR'] },
      { to: '/university/dashboard?tab=advertise', icon: ListChecks, label: 'Advertise Opportunities', roles: ['SUPERVISOR'] },
      { to: '/request-role', icon: ShieldCheck, label: 'Request a Role', roles: ['STUDENT', 'SUPERVISOR', 'INDUSTRIAL_SUPERVISOR', 'COMPANY'] },
    ],
  },
  {
    label: 'Management',
    links: [
      { to: '/university/students', icon: GraduationCap, label: 'Students', roles: ['SUPERVISOR'] },
      { to: '/university/placements', icon: RectangleHorizontal, label: 'Placement Approvals', roles: ['SUPERVISOR', 'ADMIN'] },
      { to: '/university/people', icon: Users, label: 'People & Roles', roles: ['SUPERVISOR', 'ADMIN'] },
      { to: '/company', icon: Building2, label: 'Companies', roles: ['ADMIN', 'SUPERVISOR'] },
      { to: '/admin/placements', icon: RectangleHorizontal, label: 'Internship Placement', roles: ['ADMIN'] },
      { to: '/admin/universities', icon: University, label: 'Universities', roles: ['ADMIN'] },
      { to: '/admin/role-requests', icon: ShieldCheck, label: 'Role Requests', roles: ['ADMIN'] },
      { to: '/admin/opportunities?view=review', icon: ListChecks, label: 'Review submissions', roles: ['ADMIN'], superAdminOnly: true },
      { to: '/admin/opportunities?view=distribution', icon: ListChecks, label: 'Published & distribution', roles: ['ADMIN'], superAdminOnly: true },
      { to: '/admin/opportunities?view=external', icon: Building2, label: 'External opportunities', roles: ['ADMIN'], superAdminOnly: true },
      // S6.1: the target of the OPPORTUNITY_OFFERED / OPPORTUNITY_SUBMISSION links.
      { to: '/university/opportunities', icon: ListChecks, label: 'Offer Inbox', roles: ['SUPERVISOR'] },
    ],
  },
  {
    label: 'Settings',
    links: [
      { to: '/university/schools', icon: Building2, label: 'Schools', roles: ['SUPERVISOR'] },
      { to: '/university/departments', icon: ListChecks, label: 'Departments', roles: ['SUPERVISOR'] },
      { to: '/university/programmes', icon: BookOpen, label: 'Programmes', roles: ['SUPERVISOR'] },
      { to: '/university/academic-units', icon: Building2, label: 'Academic Units', roles: ['SUPERVISOR'] },
      { to: '/university/courses', icon: BookOpen, label: 'Courses', roles: ['SUPERVISOR'] },
      { to: '/university/staff', icon: Users, label: 'Staff', roles: ['SUPERVISOR'] },
      { to: '/university/unit-courses', icon: ListChecks, label: 'Unit Courses', roles: ['SUPERVISOR'] },
      { to: '/admin/users', icon: Users, label: 'User Management', roles: ['ADMIN'] },
      { to: '/file-management', icon: FolderOpen, label: 'File Management', roles: ['ADMIN'] },
      { to: '/admin/audit-logs', icon: ListChecks, label: 'Audit Logs', roles: ['ADMIN'] },
    ],
  },
];

export function navGroupsForRole(userOrRole) {
  const user = typeof userOrRole === 'string' ? { role: userOrRole } : userOrRole || {};
  return NAV_GROUPS.map((group) => ({
    ...group,
    links: group.links.filter((link) =>
      link.roles.includes(user.role) && (!link.superAdminOnly || user.superAdmin === true)),
  })).filter((group) => group.links.length > 0);
}
