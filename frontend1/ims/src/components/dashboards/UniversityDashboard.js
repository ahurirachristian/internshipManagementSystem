import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardLayout from '../DashboardLayout';
import StudentEditModal from '../StudentEditModal';
import { CONTROL_CLASS } from '../ui/formControls';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { chartColor, seriesColor } from '../../charts/colors';
import { ChartCard, ChartEmpty, chartThemeFor } from '../../charts/ChartCard';
import ProgrammePlacementRateChart from './ProgrammePlacementRateChart';
import UnevaluatedDistributionChart from './UnevaluatedDistributionChart';
import UniversityOpportunities from './UniversityOpportunities';
import {
  deleteStudent,
  fetchUniversityStudents,
  fetchCompanies,
  fetchSupervisors,
  fetchUniversityProfile,
  fetchSchools,
  fetchDepartments,
  fetchProgrammes,
  fetchUniversitySupervisors,
  fetchIndustrialSupervisors,
  fetchUniversityStats,
  submitDiaryFeedback,
  updateStudent,
} from '../../services/api';
import {
  Pencil,
  Trash2,
  GraduationCap,
  X,
  AlertCircle,
  CheckCircle,
  Building2,
  UserPlus,
  ChevronDown,
  ChevronRight,
  School,
  List,
  ListChecks,
  BookOpen,
  Star,
  ClipboardCheck,
  FileText,
  Briefcase,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';

const emptyAssignForm = {
  studentId: '',
  internshipCompanyId: '',
  uniSupervisorId: '',
  indSupervisorId: '',
};

const UNIVERSITY_DASHBOARD_TABS = ['overview', 'students', 'analytics', 'placements', 'diaries', 'evaluations', 'academic', 'advertise'];

export default function UniversityDashboard() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  // PC11: land on Overview rather than the raw student table.
  const [activeTab, setActiveTab] = useState(() => UNIVERSITY_DASHBOARD_TABS.includes(requestedTab) ? requestedTab : 'overview');
  const [allStudents, setAllStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [assignForm, setAssignForm] = useState(emptyAssignForm);
  const [assignLoading, setAssignLoading] = useState(false);
  const [uniSupervisorRows, setUniSupervisorRows] = useState([]);
  const [indSupervisorRows, setIndSupervisorRows] = useState([]);
  const [editStudent, setEditStudent] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [university, setUniversity] = useState(null);
  const [studentsViewMode, setStudentsViewMode] = useState('all');
  const [schools, setSchools] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [programmes, setProgrammes] = useState([]);
  const [expandedUnits, setExpandedUnits] = useState({});
  const selectedUnitId = searchParams.get('unitId');
  const [stats, setStats] = useState(null);
  // PC12: charts 3 and 4 read this block. It previously logged failures to the
  // console and carried no state, so both charts had to render an empty state
  // that read as a finding about the cohort rather than a request still in flight.
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');
  const [reviewDiary, setReviewDiary] = useState(null);
  const [reviewForm, setReviewForm] = useState({ status: 'APPROVED', feedback: '' });

  useEffect(() => {
    if (UNIVERSITY_DASHBOARD_TABS.includes(requestedTab) && requestedTab !== activeTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, activeTab]);

  function handleTabChange(tab) {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === 'overview') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  }

  const loadAcademicUnits = useCallback(async () => {
    try {
      if (user.universityId) {
        const data = await fetchSchools();
        setSchools(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to load academic units', err);
    }
  }, [user.universityId]);

  useEffect(() => {
    loadStudents();
    loadCompanies();
    loadSupervisors();
    loadUniversity();
    loadAcademicUnits();
    loadDepartments();
    loadProgrammes();
    loadUniSupervisorRows();
    loadIndSupervisorRows();
    loadStats();
  }, [loadAcademicUnits]);

  async function loadStats() {
    setStatsLoading(true);
    setStatsError('');
    try {
      setStats(await fetchUniversityStats());
    } catch (err) {
      setStatsError(err.message || 'Unable to load university statistics.');
    } finally {
      setStatsLoading(false);
    }
  }

  async function loadStudents() {
    setLoading(true);
    setError('');
    try {
      setAllStudents(await fetchUniversityStudents());
    } catch (err) {
      setError(err.message || 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }

  async function loadCompanies() {
    try {
      const data = await fetchCompanies();
      setCompanies(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load companies', err);
      setCompanies([]);
    }
  }

  async function loadUniSupervisorRows() {
    try {
      const data = await fetchUniversitySupervisors();
      setUniSupervisorRows(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load university supervisors', err);
      setUniSupervisorRows([]);
    }
  }

  async function loadIndSupervisorRows() {
    try {
      const data = await fetchIndustrialSupervisors();
      setIndSupervisorRows(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load industrial supervisors', err);
      setIndSupervisorRows([]);
    }
  }

  async function loadSupervisors() {
    try {
      const data = await fetchSupervisors('UNIVERSITY');
      setSupervisors(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load supervisors', err);
      setSupervisors([]);
    }
  }

  async function loadUniversity() {
    try {
      const data = await fetchUniversityProfile();
      setUniversity(data);
    } catch (err) {
      console.error('Failed to load university', err);
    }
  }

  async function loadDepartments() {
    try {
      const data = await fetchDepartments();
      setDepartments(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load departments', err);
    }
  }

  async function loadProgrammes() {
    try {
      const data = await fetchProgrammes();
      setProgrammes(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load programmes', err);
    }
  }

  function toggleUnit(unitId) {
    setExpandedUnits((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  }

  function getUnitName(unitId) {
    if (!unitId) return 'Unassigned';
    const unit = schools.find((u) => u.schoolId === unitId);
    return unit ? unit.schoolName : `Unit ${unitId}`;
  }

  const topUnits = useMemo(
    () => schools.filter((u) => !u.parentSchoolId),
    [schools]
  );

  const childUnitsMap = useMemo(() => {
    const map = {};
    schools.forEach((u) => {
      if (u.parentSchoolId) {
        if (!map[u.parentSchoolId]) map[u.parentSchoolId] = [];
        map[u.parentSchoolId].push(u);
      }
    });
    return map;
  }, [schools]);

  const includedUnitIds = useMemo(() => {
    if (!selectedUnitId) return null;
    const ids = new Set([String(selectedUnitId)]);
    schools.forEach((u) => {
      if (String(u.parentSchoolId) === String(selectedUnitId)) {
        ids.add(String(u.schoolId));
      }
    });
    return ids;
  }, [selectedUnitId, schools]);

  const students = useMemo(
    () => allStudents,
    [allStudents]
  );

  const filteredStudents = useMemo(() => {
    const base = Array.isArray(students) ? students : [];
    if (!includedUnitIds) return base;
    return base.filter((s) => includedUnitIds.has(String(s.schoolId)));
  }, [students, includedUnitIds]);

  const studentsByUnit = useMemo(() => {
    const map = {};
    filteredStudents.forEach((s) => {
      const key = s.schoolId || 'unassigned';
      if (!map[key]) map[key] = [];
      map[key].push(s);
    });
    return map;
  }, [filteredStudents]);

  const universityDetails = university ? [
    ['University Name', university.fullName],
    ['Short Form', university.shortForm],
    ['Country', university.country],
    ['Established', university.establishedYear ? `${university.establishedYear}` : '—'],
  ] : [];

  const counts = useMemo(() => {
    const assigned = filteredStudents.filter((s) => s.internshipCompanyId != null).length;
    return {
      total: filteredStudents.length,
      assigned,
      pending: filteredStudents.length - assigned,
    };
  }, [filteredStudents]);

  async function handleAssignSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setAssignLoading(true);
    try {
      await updateStudent(assignForm.studentId, {
        internshipCompanyId: assignForm.internshipCompanyId || null,
        uniSupervisorId: assignForm.uniSupervisorId || null,
        indSupervisorId: assignForm.indSupervisorId || null,
      });
      setAssignForm(emptyAssignForm);
      setNotice('Placement assigned successfully.');
      await loadStudents();
    } catch (err) {
      setError(err.message || 'Unable to assign placement.');
    } finally {
      setAssignLoading(false);
    }
  }

  async function handleEditSave(payload) {
    await updateStudent(editStudent.id, payload);
    setNotice('Student updated successfully.');
    await loadStudents();
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this student?')) return;
    setError('');
    setNotice('');
    try {
      await deleteStudent(id);
      setNotice('Student deleted successfully.');
      await loadStudents();
    } catch (err) {
      setError(err.message || 'Unable to delete student.');
    }
  }

  function getCompanyName(student) {
    if (!student.internshipCompanyId) return '—';
    const match = companies.find((c) => String(c.id) === String(student.internshipCompanyId));
    return match ? match.name : `Company #${student.internshipCompanyId}`;
  }

  function renderStudentRow(student) {
    return (
      <tr key={student.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors">
        <td className="py-3.5 px-3 pl-5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center shrink-0 shadow-xs">
              <GraduationCap className="w-4 h-4" />
            </div>
            <span className="font-bold text-slate-900 dark:text-slate-100">{student.fullName}</span>
          </div>
        </td>
        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-400">{student.username}</td>
        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-400">{student.studentNumber}</td>
        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-400">{student.degreeProgram}</td>
        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-400">{student.yearOfStudy}</td>
        <td className="py-3.5 px-3">
          {student.internshipCompanyId ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              {getCompanyName(student)}
            </span>
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
        </td>
        <td className="py-3.5 px-3 pr-5 text-right">
          <ul className="flex items-center justify-end gap-1 list-none p-0 m-0">
            <li>
              <button
                type="button"
                onClick={() => setEditStudent(student)}
                className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
                aria-label="Edit student"
                title="Edit"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => handleDelete(student.id)}
                className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:outline-none"
                aria-label="Delete student"
                title="Delete"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          </ul>
        </td>
      </tr>
    );
  }

  function renderAllStudentsTable(list) {
    return (
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse" style={{ minWidth: '850px' }} aria-label="Students list">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 text-[11px] font-bold tracking-wider text-slate-800 dark:text-slate-200">
              <th scope="col" className="py-3.5 px-3 pl-5">Name</th>
              <th scope="col" className="py-3.5 px-3">Username</th>
              <th scope="col" className="py-3.5 px-3">Student Number</th>
              <th scope="col" className="py-3.5 px-3">Program</th>
              <th scope="col" className="py-3.5 px-3">Year</th>
              <th scope="col" className="py-3.5 px-3">Company</th>
              <th scope="col" className="py-3.5 px-3 pr-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {list.length > 0 ? (
              list.map((student) => renderStudentRow(student))
            ) : (
              <tr>
                <td colSpan={7} className="py-12 px-4 text-center">
                  <div className="max-w-sm mx-auto flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-400 mb-3">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">No students</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">No students found.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  function renderBySchool() {
    return (
      <div className="space-y-3">
        {topUnits.length > 0 ? (
          topUnits.map((unit) => {
            const children = childUnitsMap[unit.schoolId] || [];
            const unitStudents = studentsByUnit[String(unit.schoolId)] || [];
            const childStudentCount = children.reduce(
              (sum, child) => sum + (studentsByUnit[String(child.schoolId)] || []).length, 0
            );
            const totalCount = unitStudents.length + childStudentCount;
            const isExpanded = expandedUnits[unit.schoolId];

            return (
              <div key={unit.schoolId} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleUnit(unit.schoolId)}
                  className="w-full px-5 py-4 flex items-center justify-between hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center">
                      <School className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{unit.schoolName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {unit.schoolCode} &middot; {totalCount} student{totalCount !== 1 ? 's' : ''}
                      </div>
                    </div>
                  </div>
                  {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-200 dark:border-slate-800">
                    {unitStudents.length > 0 ? (
                      renderAllStudentsTable(unitStudents)
                    ) : (
                      <div className="py-6 text-center text-xs text-slate-400">No students in this school</div>
                    )}

                    {children.map((child) => {
                      const childStudents = studentsByUnit[String(child.schoolId)] || [];
                      const childExpanded = expandedUnits[child.schoolId];
                      return (
                        <div key={child.schoolId} className="border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => toggleUnit(child.schoolId)}
                            className="w-full px-5 py-3 flex items-center justify-between hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors pl-12"
                          >
                            <div className="flex items-center gap-2">
                              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{child.schoolName}</div>
                              <span className="text-[10px] text-slate-400">({childStudents.length})</span>
                            </div>
                            {childExpanded ? <ChevronDown className="w-3 h-3 text-slate-400" /> : <ChevronRight className="w-3 h-3 text-slate-400" />}
                          </button>
                          {childExpanded && childStudents.length > 0 && (
                            renderAllStudentsTable(childStudents)
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          renderAllStudentsTable(filteredStudents)
        )}

        {(studentsByUnit['unassigned'] || []).length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Unassigned Students</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Students not yet assigned to an academic unit</p>
            </div>
            {renderAllStudentsTable(studentsByUnit['unassigned'])}
          </div>
        )}
      </div>
    );
  }

  function renderStudents() {
    if (loading) {
      return (
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
          <div className="w-4 h-4 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
          <span>Loading students...</span>
        </div>
      );
    }
    return (
      <>
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">{counts.total}</div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Students</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">{counts.assigned}</div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Assigned to a Company</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">{counts.pending}</div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Awaiting Placement</div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="text-2xl font-extrabold text-teal-700">{schools.length}</div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Schools</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="text-2xl font-extrabold text-teal-700">{departments.length}</div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Departments</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="text-2xl font-extrabold text-teal-700">{programmes.length}</div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Programmes</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="text-2xl font-extrabold text-teal-700">{counts.total > 0 ? Math.round((counts.assigned / counts.total) * 100) : 0}%</div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Placement Rate</div>
          </div>
        </div>

        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">My Students</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Students assigned under your supervision</p>
                </div>
              </div>
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setStudentsViewMode('all')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    studentsViewMode === 'all'
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  All Students
                </button>
                <button
                  type="button"
                  onClick={() => setStudentsViewMode('bySchool')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    studentsViewMode === 'bySchool'
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <School className="w-3.5 h-3.5" />
                  By School
                </button>
              </div>
            </div>
          </div>

          {selectedUnitId && (
            <div className="px-5 py-2 bg-teal-50/60 border-b border-teal-200/50 flex items-center gap-2">
              <span className="text-xs font-semibold text-teal-800">
                Filtered by: {getUnitName(parseInt(selectedUnitId, 10))}
              </span>
              <a href="/university/dashboard" className="text-xs font-bold text-teal-600 hover:text-teal-800 underline">Clear filter</a>
            </div>
          )}

          {studentsViewMode === 'all' ? renderAllStudentsTable(filteredStudents) : renderBySchool()}
        </section>
      </>
    );
  }

  function renderCredentials() {
    return (
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Assign Student Placement</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Attach a registered student to a company and supervisors.</p>
          </div>
        </div>
        {allStudents.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No students available to assign yet.</p>
        ) : (
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="assign-student" className="block text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-1.5">
                Student <span className="text-rose-600">*</span>
              </label>
              <select
                id="assign-student"
                value={assignForm.studentId}
                onChange={(e) => setAssignForm({ ...assignForm, studentId: e.target.value })}
                required
                className={CONTROL_CLASS}
              >
                <option value="">Select student…</option>
                {allStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {(st.fullName || [st.firstName, st.lastName].filter(Boolean).join(' '))} ({st.studentNumber})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="assign-company" className="block text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-1.5">
                Company
              </label>
              <select
                id="assign-company"
                value={assignForm.internshipCompanyId}
                onChange={(e) => setAssignForm({ ...assignForm, internshipCompanyId: e.target.value })}
                className={CONTROL_CLASS}
              >
                <option value="">None (pending)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="assign-uni-supervisor" className="block text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-1.5">
                University Supervisor
              </label>
              <select
                id="assign-uni-supervisor"
                value={assignForm.uniSupervisorId}
                onChange={(e) => setAssignForm({ ...assignForm, uniSupervisorId: e.target.value })}
                className={CONTROL_CLASS}
              >
                <option value="">None</option>
                {uniSupervisorRows.map((sup) => (
                  <option key={sup.id} value={sup.id}>{sup.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="assign-ind-supervisor" className="block text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-1.5">
                Industrial Supervisor
              </label>
              <select
                id="assign-ind-supervisor"
                value={assignForm.indSupervisorId}
                onChange={(e) => setAssignForm({ ...assignForm, indSupervisorId: e.target.value })}
                className={CONTROL_CLASS}
              >
                <option value="">None</option>
                {indSupervisorRows.map((sup) => (
                  <option key={sup.id} value={sup.id}>{sup.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={assignLoading || !assignForm.studentId}
              className="h-9 px-3.5 py-2 rounded-xl bg-primary hover:bg-primary text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <UserPlus className="w-4 h-4" />
              {assignLoading ? 'Saving...' : 'Assign Placement'}
            </button>
          </div>
        </form>
        )}
      </section>
    );
  }

  function renderAcademicStructure() {
    return (
      <div className="space-y-6">
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
                <School className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Schools</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{schools.length} school{schools.length !== 1 ? 's' : ''} registered</p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 text-[11px] font-bold tracking-wider text-slate-800 dark:text-slate-200">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Students</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {schools.map((s) => (
                  <tr key={s.schoolId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{s.schoolId}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100">{s.schoolName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{s.schoolCode || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{s.type || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {allStudents.filter((st) => String(st.schoolId) === String(s.schoolId)).length}
                    </td>
                  </tr>
                ))}
                {schools.length === 0 && (
                  <tr><td colSpan={5} className="py-8 text-center text-xs text-slate-400">No schools found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-700">
                  <ListChecks className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Departments</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{departments.length} department{departments.length !== 1 ? 's' : ''}</p>
                </div>
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50/90 dark:bg-slate-800/60">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold tracking-wider text-slate-800 dark:text-slate-200">
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">School</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {departments.map((d) => {
                    const school = schools.find((s) => String(s.schoolId) === String(d.schoolId));
                    return (
                      <tr key={d.departmentId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                        <td className="py-2.5 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100">{d.departmentName}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">{school ? school.schoolName : '—'}</td>
                      </tr>
                    );
                  })}
                  {departments.length === 0 && (
                    <tr><td colSpan={2} className="py-6 text-center text-xs text-slate-400">No departments</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Programmes</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{programmes.length} programme{programmes.length !== 1 ? 's' : ''}</p>
                </div>
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50/90 dark:bg-slate-800/60">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold tracking-wider text-slate-800 dark:text-slate-200">
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {programmes.map((p) => (
                    <tr key={p.programmeId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                      <td className="py-2.5 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100">{p.programmeName}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">{p.programmeCode}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">{p.programmeLevel}</td>
                    </tr>
                  ))}
                  {programmes.length === 0 && (
                    <tr><td colSpan={3} className="py-6 text-center text-xs text-slate-400">No programmes</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    );
  }

  async function handleDiaryReview(event) {
    event.preventDefault();
    if (!reviewDiary) return;
    setError('');
    setNotice('');
    try {
      await submitDiaryFeedback(reviewDiary.id, {
        status: reviewForm.status,
        feedback: reviewForm.feedback,
      });
      setNotice('Diary review saved.');
      setReviewDiary(null);
      setReviewForm({ status: 'APPROVED', feedback: '' });
      await loadStats();
    } catch (err) {
      setError(err.message || 'Unable to save diary review.');
    }
  }

  function renderCompaniesAndPlacements() {
    const companies = stats?.companies?.companies || [];
    const byStatus = stats?.placements?.byStatus || {};
    // PC6e: derive the row order from the payload instead of restating the
    // status vocabulary. The hardcoded five here dropped OFFERED — the first
    // state the offer pipeline sets — so the pie's total silently disagreed
    // with the placement count. The backend zero-fills all six states, so this
    // also keeps the two charts aligned if states are ever added.
    const statuses = Object.keys(byStatus);
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Companies Hosting Interns</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stats?.companies?.distinctCompanies || 0} distinct company/companies
                  </p>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 text-[11px] font-bold tracking-wider text-slate-800 dark:text-slate-200">
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Interns</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {companies.length > 0 ? companies.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                      <td className="py-3 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100">{c.companyName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{c.internCount}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={2} className="py-8 text-center text-xs text-slate-400">No companies hosting interns yet</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Placement Status</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Distribution across the internship lifecycle</p>
                </div>
              </div>
            </div>
            <div className="p-5 space-y-3">
              {statuses.map((s) => {
                const n = byStatus[s] || 0;
                return (
                  <div key={s} className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase">{s}</span>
                    <span className="inline-flex items-center justify-center min-w-9 px-2.5 py-1 text-xs font-extrabold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg">{n}</span>
                  </div>
                );
              })}
              <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">Placement Rate</span>
                <span className="text-xs font-extrabold text-teal-700">{stats?.rosters?.placementRatePct ?? 0}%</span>
              </div>
              {Object.keys(byStatus).length === 0 && (
                <p className="text-xs text-slate-400">No placement data yet.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // PC11: the landing tab. It deliberately ships NO new chart — the eight
  // charts are the ones Analytics already renders, mounted here unchanged by
  // delegating to renderAnalytics(). Adding a second implementation would mean
  // two sets of labels and empty states to keep in step, and the plan's whole
  // argument is that finished charts were hidden one click away.
  //
  // What Overview adds over Analytics is the diary-attention count, because
  // that is the one number a supervisor is expected to act on before looking at
  // any chart: students who have gone quiet and need chasing.
  function renderOverview() {
    const rosters = stats?.rosters || {};
    const d = stats?.diaries || {};
    const attention = stats?.attention || {};
    const ev = stats?.analytics?.evaluations || {};

    const kpis = [
      ['Students', rosters.totalStudents ?? 0, `${rosters.pending ?? 0} awaiting a company`],
      ['Assigned', rosters.assigned ?? 0, `${rosters.totalStudents ?? 0} total students`],
      ['Diary attention', attention.total ?? 0,
        `No diary filed in ${attention.windowHours ? `${Math.round(attention.windowHours / 24)} days` : 'the window'}`],
      ['Awaiting review', d.pendingReview ?? 0, `${d.totalEntries ?? 0} diary entries filed`],
    ];

    return (
      <div className="space-y-6">
        <section aria-labelledby="overview-heading">
          <h2 id="overview-heading" className="sr-only">Overview</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {kpis.map(([label, value, sub]) => (
              <div
                key={label}
                // Named as a group so each figure is reachable as one unit by
                // assistive tech, instead of three loose numbers that read
                // without knowing which is which.
                role="group"
                aria-label={`${label}: ${value}`}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5"
              >
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-slate-100">{value}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</p>
              </div>
            ))}
          </div>
        </section>

        {/* PC12 chart 3: derived from the by-student evaluation counts PC11
            already fetched, so no new request. */}
        <ProgrammePlacementRateChart
          rates={stats?.rosters?.programmePlacementRates}
          error={statsError}
          loading={statsLoading && !stats}
        />

        <UnevaluatedDistributionChart
          buckets={stats?.evaluations?.byEvaluationCount}
          totalStudents={rosters.totalStudents ?? 0}
          error={statsError}
          loading={statsLoading && !stats}
        />

        {/* Evaluation readiness, read from the same analytics block the charts
            below consume rather than from a second source. */}
        <section
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5"
          aria-labelledby="overview-readiness-heading"
        >
          <h3 id="overview-readiness-heading" className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Evaluation readiness
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4">
            Students with enough diary entries to be assessed, and how many have an evaluation
          </p>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              ['Mid-term ready', ev.midTermReady ?? 0],
              ['Final report ready', ev.finalReportReady ?? 0],
              ['Evaluated students', ev.evaluatedStudents ?? 0],
              ['Total evaluations', ev.totalEvaluations ?? 0],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-slate-100">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Analytics
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 mb-3">
            The same charts as the Analytics tab
          </p>
          {renderAnalytics()}
        </div>
      </div>
    );
  }

  function renderAnalytics() {
    const a = stats?.analytics || {};
    const byYear = a.byYearOfStudy || [];
    const bySchool = a.bySchool || [];
    const byProgramme = a.byProgramme || [];
    const byCompany = a.byCompany || [];
    const byGender = a.byGender || [];
    const placementStatus = a.placementStatus || {};
    const diaryStatus = a.diaryStatus || {};
    const avgScores = a.avgScores || {};

    const placementPie = Object.entries(placementStatus)
      .map(([status, v]) => ({ name: status, value: typeof v === 'object' ? (v.count || 0) : (v || 0) }))
      .filter((d) => d.value > 0);
    const diaryPie = Object.entries(diaryStatus)
      .map(([status, v]) => ({ name: status, value: typeof v === 'object' ? (v.count || 0) : (v || 0) }))
      .filter((d) => d.value > 0);
    const scoreRadar = [
      { metric: 'Punctuality', value: avgScores.punctuality ?? 0 },
      { metric: 'Work Ethics', value: avgScores.practicalWorkEthics ?? 0 },
      { metric: 'Attendance', value: avgScores.attendance ?? 0 },
      { metric: 'Performance', value: avgScores.workplacePerformance ?? 0 },
    ];
    const hasScores = scoreRadar.some((d) => d.value > 0);

    // PC12: the theme object is derived once here rather than restated in every
    // chart, so a chart cannot forget to honour the dark-mode tokens.
    const {
      tick: chartTick,
      grid: chartGrid,
      tickProps: chartTickProps,
      tooltipStyle: chartTooltipStyle,
      labelStyle: chartLabelStyle,
      legendStyle: chartLegendStyle,
    } = chartThemeFor(isDark);

    // PC12: Card and Empty now live in src/charts/ChartCard so the eight PC12
    // charts share one accessibility contract instead of copying this one.
    const card = (title, subtitle, children, summary) => (
      <ChartCard title={title} subtitle={subtitle} summary={summary}>{children}</ChartCard>
    );

    const empty = (msg) => <ChartEmpty message={msg} />;

    // Shared by the chart labels above so each sentence names its largest segment
    // rather than only listing values.
    const sumOf = (rows, key) => rows.reduce((t, r) => t + (Number(r[key]) || 0), 0);
    const topOf = (rows, key) => (rows.length ? rows.reduce((a, b) => (b[key] > a[key] ? b : a))[key] : '—');

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {card('Students by Year of Study', 'Headcount per academic year', (
            byYear.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={byYear} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                  <XAxis dataKey="year" tick={chartTickProps} />
                  <YAxis allowDecimals={false} tick={chartTickProps} />
                  <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                  <Bar dataKey="count" fill={seriesColor('primary', isDark)} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : empty('No student data yet')
          ), byYear.length
            ? `${byYear.length} academic ${byYear.length === 1 ? 'year' : 'years'}: ${byYear
              .map((d) => `${d.year} ${d.count}`)
              .join(', ')}. Largest is ${topOf(byYear, 'year')}.`
            : null)}

          {card('Gender Breakdown', 'Male / female split of your interns', (
            byGender.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={byGender} dataKey="count" nameKey="gender" cx="50%" cy="50%" outerRadius={90} label>
                    {byGender.map((_, i) => <Cell key={i} fill={chartColor(i, isDark)} />)}
                  </Pie>
                  <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                  <Legend wrapperStyle={chartLegendStyle} />
                </PieChart>
              </ResponsiveContainer>
            ) : empty('No gender data yet')
          ), byGender.length
            ? `${sumOf(byGender, 'count')} students by gender: ${byGender
              .map((d) => `${d.gender} ${d.count}`)
              .join(', ')}. Largest group is ${topOf(byGender, 'gender')}.`
            : null)}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {card('Students by School', 'Placed vs total per school', (
            bySchool.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={bySchool} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: chartTick }} interval={0} />
                  <YAxis allowDecimals={false} tick={chartTickProps} />
                  <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                  <Legend wrapperStyle={chartLegendStyle} />
                  <Bar dataKey="count" name="Total" fill={seriesColor('accent', isDark)} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="assigned" name="Placed" fill={seriesColor('primary', isDark)} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : empty('No school data yet')
          ), bySchool.length
            ? `${bySchool.length} ${bySchool.length === 1 ? 'school' : 'schools'}: ${bySchool
              .map((d) => `${d.name} ${d.count} total, ${d.assigned} placed`)
              .join('; ')}. Largest is ${topOf(bySchool, 'name')}.`
            : null)}

          {card('Students by Programme', 'Headcount per programme', (
            byProgramme.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={byProgramme} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                  <XAxis type="number" allowDecimals={false} tick={chartTickProps} />
                  <YAxis type="category" dataKey="programme" width={150} tick={chartTickProps} />
                  <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                  <Bar dataKey="count" fill={seriesColor('violet', isDark)} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : empty('No programme data yet')
          ), byProgramme.length
            ? `${byProgramme.length} ${byProgramme.length === 1 ? 'programme' : 'programmes'}: ${byProgramme
              .map((d) => `${d.programme} ${d.count}`)
              .join(', ')}. Largest is ${topOf(byProgramme, 'programme')}.`
            : null)}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {card('Interns per Company', 'Hosting companies ranked by intern count', (
            byCompany.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={byCompany} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                  <XAxis type="number" allowDecimals={false} tick={chartTickProps} />
                  <YAxis type="category" dataKey="company" width={120} tick={chartTickProps} />
                  <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                  <Bar dataKey="interns" fill={seriesColor('sky', isDark)} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : empty('No company data yet')
          ), byCompany.length
            ? `${byCompany.length} hosting ${byCompany.length === 1 ? 'company' : 'companies'}: ${byCompany
              .map((d) => `${d.company} ${d.interns}`)
              .join(', ')}. Largest is ${topOf(byCompany, 'company')}.`
            : null)}

          {card('Placement Status', 'Internship lifecycle distribution', (
            placementPie.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={placementPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                    {placementPie.map((_, i) => <Cell key={i} fill={chartColor(i, isDark)} />)}
                  </Pie>
                  <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                  <Legend wrapperStyle={chartLegendStyle} />
                </PieChart>
              </ResponsiveContainer>
            ) : empty('No placement data yet')
          ), placementPie.length
            ? `Placement lifecycle: ${placementPie
              .map((d) => `${d.name} ${d.value}`)
              .join(', ')}. Largest is ${placementPie[0].name} with ${placementPie[0].value}.`
            : null)}

          {card('Diary Review Status', 'Logbook entries by review state', (
            diaryPie.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={diaryPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                    {diaryPie.map((_, i) => <Cell key={i} fill={chartColor(i, isDark)} />)}
                  </Pie>
                  <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                  <Legend wrapperStyle={chartLegendStyle} />
                </PieChart>
              </ResponsiveContainer>
            ) : empty('No diary data yet')
          ), diaryPie.length
            ? `Diary review state: ${diaryPie
              .map((d) => `${d.name} ${d.value}`)
              .join(', ')}. Largest is ${diaryPie[0].name} with ${diaryPie[0].value}.`
            : null)}
        </div>

        {card('Average Evaluation Scores', 'Mean scores across evaluation criteria (0-10)', (
          hasScores ? (
            <ResponsiveContainer width="100%" height={280}>
              <RadarChart data={scoreRadar} outerRadius={110}>
                <PolarGrid stroke={chartGrid} />
                <PolarAngleAxis dataKey="metric" tick={chartTickProps} />
                <PolarRadiusAxis angle={30} domain={[0, 10]} tick={chartTickProps} />
                <Radar dataKey="value" stroke={seriesColor('primary', isDark)} fill={seriesColor('primary', isDark)} fillOpacity={0.4} />
                <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
              </RadarChart>
            </ResponsiveContainer>
          ) : empty('No evaluation scores yet')
        ), hasScores
          ? `Mean evaluation scores out of 10: ${scoreRadar
            .map((d) => `${d.metric} ${d.value}`)
            .join(', ')}.`
          : null)}
      </div>
    );
  }

  function renderDiaries() {    const d = stats?.diaries || { totalEntries: 0, pendingReview: 0, reviewed: 0, recent: [] };
    const attention = stats?.attention || { windowHours: 48, sinceDate: null, total: 0, neverFiled: 0, students: [] };
    const statCards = [
      ['Total Entries', d.totalEntries],
      ['Pending Review', d.pendingReview],
      ['Reviewed', d.reviewed],
    ];
    return (
      <div className="space-y-6">
        <section
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
          aria-labelledby="diary-attention-heading"
        >
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 id="diary-attention-heading" className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Needs Diary Attention
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {attention.windowHours >= 48
                    ? `${Math.round(attention.windowHours / 24)}-day window`
                    : `${attention.windowHours}-hour window`}
                  {attention.sinceDate ? `, since ${attention.sinceDate}` : ''}
                </p>
              </div>
              <span className="ml-auto text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                {attention.total}
              </span>
            </div>
          </div>

          {attention.students.length > 0 ? (
            <>
              <p className="px-5 pt-4 text-[11px] text-slate-500 dark:text-slate-400">
                {attention.neverFiled} {attention.neverFiled === 1 ? 'student has' : 'students have'} never filed an entry.
                Chase these first; a stalled logbook blocks the final report.
              </p>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {attention.students.map((s) => (
                  <li key={s.studentId} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {`${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Unnamed student'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{s.studentNumber}</div>
                    </div>
                    <span className="ml-auto shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700">
                      {s.neverFiled
                        ? 'Never filed'
                        : `${s.daysSinceLastEntry} ${s.daysSinceLastEntry === 1 ? 'day' : 'days'} ago`}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="px-5 py-10 text-center">
              <p className="text-xs font-bold text-emerald-700">Every student has a current entry</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                No one is outside the {Math.round((attention.windowHours || 48) / 24)}-day window.
              </p>
            </div>
          )}
        </section>

        <div className="grid grid-cols-3 gap-4">
          {statCards.map(([label, value]) => (
            <div key={label} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
              <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">{value}</div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
            </div>
          ))}
        </div>

        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Recent Diary Submissions</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Latest logbook entries from your students</p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse" style={{ minWidth: '700px' }} aria-label="Diary submissions">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 text-[11px] font-bold tracking-wider text-slate-800 dark:text-slate-200">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Student No</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Feedback</th>
                  <th className="py-3 px-4 pr-5 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {d.recent.length > 0 ? d.recent.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                    <td className="py-3 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100">{row.studentName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{row.studentNo}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{row.date}</td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        row.status === 'PENDING' ? 'bg-amber-50 text-amber-700'
                        : row.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-violet-50 text-violet-700'
                      }`}>
                        {row.status || 'PENDING'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{row.hasFeedback ? 'Yes' : '—'}</td>
                    <td className="py-3 px-4 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => { setReviewDiary(row); setReviewForm({ status: row.status && row.status !== 'PENDING' ? row.status : 'APPROVED', feedback: '' }); }}
                        className="p-1.5 text-teal-600 hover:text-teal-800 hover:bg-teal-50 rounded-lg transition-colors"
                        aria-label="Review diary"
                        title="Review"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="py-10 text-center text-xs text-slate-400">No diary submissions yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  function renderEvaluations() {
    const e = stats?.evaluations || { totalEvaluations: 0, evaluatedStudents: 0, midTermReady: 0, finalReportReady: 0, byStudent: [], averageScores: {} };
    const statCards = [
      ['Evaluated Students', e.evaluatedStudents],
      ['Evaluations', e.totalEvaluations],
      ['Mid-term Ready', e.midTermReady],
      ['Final Report Ready', e.finalReportReady],
    ];
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {statCards.map(([label, value]) => (
            <div key={label} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
              <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">{value}</div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
            </div>
          ))}
        </div>

        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-700">
                <Star className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Evaluation & Progress</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Per-student evaluation status and report milestones (5 = mid-term, 10 = final)</p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse" style={{ minWidth: '820px' }} aria-label="Evaluations">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 text-[11px] font-bold tracking-wider text-slate-800 dark:text-slate-200">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Student No</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Diaries</th>
                  <th className="py-3 px-4">Mid-term</th>
                  <th className="py-3 px-4">Final Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {e.byStudent.length > 0 ? e.byStudent.map((s) => (
                  <tr key={s.studentId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                    <td className="py-3 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100">{s.studentName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{s.studentNo}</td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        s.evaluated ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        {s.evaluated ? 'Evaluated' : 'Not Evaluated'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{s.diaryCount}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{s.midTermReady ? '✓' : '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{s.finalReportReady ? '✓' : '—'}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="py-10 text-center text-xs text-slate-400">No students to show</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  return (
    <DashboardLayout
      title="University Dashboard"
      subtitle={university ? `Welcome, ${university.fullName}` : 'Welcome,'}
      tabs={[
        // PC11: Overview first, and the default tab below. Overview mounts the
        // existing eight charts, so this only changes what is visible on landing
        // — it adds no new chart and no new backend query.
        { id: 'overview', label: 'Overview' },
        { id: 'students', label: 'Students' },
        { id: 'analytics', label: 'Analytics' },
        { id: 'placements', label: 'Placements & Companies' },
        { id: 'diaries', label: 'Diaries' },
        { id: 'evaluations', label: 'Evaluations' },
        { id: 'academic', label: 'Academic Structure' },
        // S3.4: R5 sources it, R6 proposes it — one form, both stories.
        { id: 'advertise', label: 'Advertise' },
      ]}
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      <div className="space-y-6 max-w-7xl mx-auto">

        {notice && (
          <div role="status" className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-emerald-900 text-sm animate-in fade-in">
            <div className="flex items-center gap-2.5">
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
              <span className="font-medium">{notice}</span>
            </div>
            <button type="button" onClick={() => setNotice('')} className="text-emerald-600 hover:text-emerald-900 p-1 rounded" aria-label="Dismiss">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-rose-900 text-sm animate-in fade-in">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span className="font-medium">{error}</span>
            </div>
            <button type="button" onClick={() => setError('')} className="text-rose-600 hover:text-rose-900 p-1 rounded" aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {university && (
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{university.fullName}</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">University Profile</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {universityDetails.map(([label, value]) => (
                <div key={label} className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-3 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">{label}</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{value || '—'}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'overview' && renderOverview()}
        {activeTab === 'students' && renderStudents()}
        {activeTab === 'analytics' && renderAnalytics()}
        {activeTab === 'placements' && (<>
          {renderCompaniesAndPlacements()}
          {renderCredentials()}
        </>)}
        {activeTab === 'diaries' && renderDiaries()}
        {activeTab === 'evaluations' && renderEvaluations()}
        {activeTab === 'academic' && renderAcademicStructure()}
        {activeTab === 'advertise' && <UniversityOpportunities />}
      </div>

      {editStudent && (
        <StudentEditModal
          student={editStudent}
          title={`Edit Student: ${editStudent.fullName}`}
          onClose={() => setEditStudent(null)}
          onSubmit={handleEditSave}
          companies={companies}
          supervisors={supervisors}
        />
      )}

      {reviewDiary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setReviewDiary(null)} />
          <form onSubmit={handleDiaryReview} className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Review Diary</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{reviewDiary.studentName} · {reviewDiary.date}</p>
                </div>
              </div>
              <button type="button" onClick={() => setReviewDiary(null)} className="text-slate-400 hover:text-slate-700 dark:text-slate-300 p-1 rounded" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-1.5">Status</label>
              <select
                value={reviewForm.status}
                onChange={(e) => setReviewForm({ ...reviewForm, status: e.target.value })}
                className={CONTROL_CLASS}
              >
                <option value="APPROVED">Approved</option>
                <option value="NEEDS_REVISION">Needs Revision</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-1.5">Feedback</label>
              <textarea
                value={reviewForm.feedback}
                onChange={(e) => setReviewForm({ ...reviewForm, feedback: e.target.value })}
                rows={4}
                placeholder="Feedback to the student..."
                className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none transition-all shadow-xs font-medium"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReviewDiary(null)} className="h-9 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:bg-slate-800/40 transition-all">
                Cancel
              </button>
              <button type="submit" className="h-9 px-3.5 py-2 rounded-xl bg-primary hover:bg-primary text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5">
                <ClipboardCheck className="w-4 h-4" />
                Save Review
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
