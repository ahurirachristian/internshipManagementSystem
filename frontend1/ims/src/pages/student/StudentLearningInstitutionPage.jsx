import { useEffect, useState } from 'react';
import { AlertCircle, GraduationCap, Loader2 } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { fetchMyLearningInstitute } from '../../services/api';

export default function StudentLearningInstitutionPage() {
  const [inst, setInst] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError('');
      try { setInst(await fetchMyLearningInstitute()); }
      catch (err) { if (err?.status !== 404 && !cancelled) setError(err.message || 'Unable to load learning institution.'); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  const rows = inst ? [
    ['University Name', inst.name], ['Short Form', inst.shortForm], ['Full Name', inst.fullName],
    ['Email', inst.email], ['Phone', inst.phone], ['Address', inst.address], ['Website', inst.website],
  ] : [];

  return (
    <DashboardLayout title="Learning Institution" subtitle="Your assigned learning institution details">
      {loading && <div className="flex items-center justify-center py-12" role="status"><Loader2 className="w-5 h-5 text-teal-600 animate-spin" /><span className="ml-2 text-sm text-slate-500">Loading learning institution...</span></div>}
      {error && <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-rose-900 text-sm"><AlertCircle className="w-5 h-5 text-rose-600 shrink-0" /><span className="font-medium">{error}</span></div>}
      {!loading && !error && !inst && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-8 text-center">
          <GraduationCap className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">No learning institution assigned</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Your university/institution details will appear here once linked to your account.</p>
        </div>
      )}
      {!loading && inst && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-6">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4">Learning Institution</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rows.map(([label, value]) => (
              <div key={label} className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">{label}</p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{value || '—'}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
