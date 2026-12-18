import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import EvaluationScoresChart from '../../components/dashboards/EvaluationScoresChart';
import DiaryCadenceChart from '../../components/dashboards/DiaryCadenceChart';
import OverviewSection from '../../components/dashboards/OverviewSection';
import InternshipProgress from '../../components/InternshipProgress';
import StudentDataProvider, { useStudentData } from '../../context/StudentDataContext';
import { studentPlacementStatusLabel } from '../../components/dashboards/StudentDashboard';
import {
  fetchMyCompany,
  fetchMyEvaluations,
  fetchMyPlacement,
} from '../../services/api';

function OverviewBody({ placement, company, evaluations, loadError, evaluationError, onRetry }) {
  const { diaries, loading: diaryLoading, error: diaryError, reload: reloadDiaries } = useStudentData();
  const hostName = placement?.opportunity?.externalOrgName
    || company?.companyName
    || (placement?.companyId ? `Company #${placement.companyId}` : 'Not assigned');
  const error = loadError || diaryError || evaluationError;

  function retry() {
    reloadDiaries();
    onRetry();
  }

  return (
    <>
      {error && (
        <div role="alert" className="p-3.5 bg-danger-bg border border-danger-border rounded-xl flex items-center gap-2.5 text-danger-text text-sm">
          <AlertCircle className="w-5 h-5 text-danger-icon shrink-0" />
          <span className="font-medium flex-1">{error}</span>
          <button
            type="button"
            onClick={retry}
            className="rounded-lg border border-danger-border px-3 py-1.5 text-xs font-bold hover:bg-white"
          >
            Try again
          </button>
        </div>
      )}

      <InternshipProgress />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">My Internship Placement</h2>
          {placement ? (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {hostName}
                {' · University supervisor: '}
                {placement.universitySupervisor || 'Pending assignment'}
              </p>
              {placement.opportunity && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {placement.opportunity.title}
                  {placement.opportunity.location ? ` · ${placement.opportunity.location}` : ''}
                  {placement.opportunity.startDate || placement.opportunity.endDate
                    ? ` · ${placement.opportunity.startDate || 'Start date pending'} – ${placement.opportunity.endDate || 'End date pending'}`
                    : ''}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">No placement record yet. Your placement details will appear here once assigned.</p>
          )}
        </div>
        {placement && (
          <div className="flex flex-col items-end gap-1">
            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold ${placement.status === 'CANCELLED' ? 'bg-danger-bg text-danger-text border border-danger-border' : placement.status === 'ACTIVE' || placement.status === 'ASSIGNED' || placement.status === 'COMPLETED' ? 'bg-reviewed-bg text-reviewed-text border border-reviewed-border' : 'bg-awaiting-bg text-awaiting-text border border-awaiting-border'}`}>
              {studentPlacementStatusLabel(placement.status)}
            </span>
            {placement.status === 'OFFERED' && (
              <span className="text-[10px] text-slate-500 dark:text-slate-400">Your university will assign an academic supervisor.</span>
            )}
          </div>
        )}
      </div>

      <OverviewSection showError={false} />

      <EvaluationScoresChart evaluations={evaluations} error="" loading={false} />
      <DiaryCadenceChart diaries={diaries} error="" loading={diaryLoading} />

      {!diaryLoading && !error && diaries.length === 0 && evaluations.length === 0 && !placement && (
        <div role="status" className="p-3.5 bg-info-bg border border-info-border rounded-xl flex items-center gap-2.5 text-info-text text-sm">
          <CheckCircle className="w-5 h-5 text-info-icon shrink-0" />
          <span className="font-medium">Your overview will fill in as your diaries, evaluations, and placement are recorded.</span>
        </div>
      )}
    </>
  );
}

export default function StudentOverviewPage() {
  const [placement, setPlacement] = useState(null);
  const [company, setCompany] = useState(null);
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [evaluationError, setEvaluationError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setEvaluationError('');
    const [placementR, companyR, evaluationsR] = await Promise.allSettled([
      fetchMyPlacement(),
      fetchMyCompany(),
      fetchMyEvaluations(),
    ]);
    if (placementR.status === 'fulfilled') setPlacement(placementR.value || null);
    else setPlacement(null);
    if (companyR.status === 'fulfilled') setCompany(companyR.value || null);
    else setCompany(null);
    if (evaluationsR.status === 'fulfilled') {
      setEvaluations(Array.isArray(evaluationsR.value) ? evaluationsR.value : []);
    } else {
      setEvaluations([]);
      setEvaluationError(evaluationsR.reason?.message || 'Unable to load evaluation results.');
    }
    const placementOrCompanyFailed = placementR.status === 'rejected' || companyR.status === 'rejected';
    setLoadError(placementOrCompanyFailed ? 'Unable to load placement details.' : '');
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <DashboardLayout title="Overview" subtitle="Your internship results and progress">
      {loading && (
        <div className="flex items-center justify-center py-10" role="status">
          <Loader2 className="w-5 h-5 text-primary animate-spin" />
          <span className="ml-2 text-sm text-slate-500">Loading overview...</span>
        </div>
      )}

      {!loading && (
        <StudentDataProvider>
          <OverviewBody
            placement={placement}
            company={company}
            evaluations={evaluations}
            loadError={loadError}
            evaluationError={evaluationError}
            onRetry={load}
          />
        </StudentDataProvider>
      )}
    </DashboardLayout>
  );
}
