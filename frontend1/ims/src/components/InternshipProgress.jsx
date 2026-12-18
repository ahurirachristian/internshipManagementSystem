import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, ListTodo, Loader2 } from 'lucide-react';
import { API_ROOT } from '../services/api';

const MILESTONES = [
  { key: 'startDate', label: 'Orientation / Start Date' },
  { key: 'logbook', label: 'Weekly Logbook Submissions' },
  { key: 'midTerm', label: 'Mid-Term Readiness (5 diaries)' },
  { key: 'finalReport', label: 'Final Report Readiness (10 diaries)' },
];

export default function InternshipProgress() {
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadProgress() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(`${API_ROOT}/api/students/me/progress`, {
          credentials: 'include',
        });
        if (!response.ok) {
          throw new Error('Failed to load progress');
        }
        setProgress(await response.json());
      } catch (err) {
        setError(err.message || 'Unable to load progress.');
      } finally {
        setLoading(false);
      }
    }

    loadProgress();
  }, []);

  const diaryCount = progress?.diaryCount ?? 0;
  const steps = useMemo(() => [
    Boolean(progress?.startDate),
    diaryCount > 0,
    Boolean(progress?.midTerm) || diaryCount >= 5,
    Boolean(progress?.finalReport) || diaryCount >= 10,
  ], [progress, diaryCount]);

  const completedCount = steps.filter(Boolean).length;
  const activeIndex = steps.findIndex((step) => !step);
  const percentage = Math.round((completedCount / MILESTONES.length) * 100);
  const lineWidth = `${Math.min(completedCount / (MILESTONES.length - 1), 1) * 100}%`;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-5 h-5 text-primary animate-spin" />
        <span className="ml-2 text-sm text-slate-500">Loading progress...</span>
      </div>
    );
  }

  return (
    <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5" aria-labelledby="progress-title">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
        <div>
          <div className="flex items-center gap-2">
            <ListTodo className="w-5 h-5 text-primary" />
            <h2 id="progress-title" className="text-base font-bold text-slate-900 dark:text-slate-100">Internship Readiness</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {completedCount} of {MILESTONES.length} milestones completed
            {diaryCount > 0 && ` · ${diaryCount} diary ${diaryCount === 1 ? 'entry' : 'entries'}`}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">Based on your start date and diary entries.</p>
        </div>
        <div className="text-2xl font-bold text-primary" aria-label={`${percentage}% complete`}>
          {percentage}%
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-5 p-3.5 bg-danger-bg border border-danger-border rounded-xl flex items-start gap-2.5 text-danger-text text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="relative px-3 pt-2">
        <div className="absolute top-5 left-6 right-6 h-1 bg-slate-200 dark:bg-slate-700 rounded-full" aria-hidden="true" />
        <div
          className="absolute top-5 left-6 h-1 bg-primary rounded-full transition-all duration-500"
          style={{ width: lineWidth }}
          aria-hidden="true"
        />

        <div className="flex items-start justify-between relative z-10">
          {MILESTONES.map((milestone, index) => {
            const isCompleted = steps[index];
            const isActive = index === activeIndex;

            return (
              <div key={milestone.key} className="flex flex-col items-center gap-2.5 relative flex-1 min-w-0">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold border-[3px] transition-all shrink-0 ${
                    isCompleted
                      ? 'bg-primary text-white border-primary'
                      : isActive
                        ? 'bg-white dark:bg-slate-900 text-primary border-primary ring-4 ring-primary/15'
                        : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-300 dark:border-slate-600'
                  }`}
                  aria-label={`${milestone.label}: ${isCompleted ? 'completed' : isActive ? 'in progress' : 'pending'}`}
                >
                  {isCompleted ? <Check className="w-4 h-4" /> : index + 1}
                </div>
                <div
                  className={`text-center text-[11px] max-w-[110px] leading-tight ${
                    isActive || isCompleted ? 'font-semibold text-slate-900 dark:text-slate-100' : 'font-normal text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {milestone.label}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
