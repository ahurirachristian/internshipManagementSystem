import { useEffect, useState } from 'react';
import { AlertCircle, UserCheck, Loader2 } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { fetchMyIndustrialSupervisor } from '../../services/api';

export default function StudentIndustrialSupervisorPage() {
  const [sup, setSup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { let c=false; (async()=>{ setLoading(true); setError(''); try{ setSup(await fetchMyIndustrialSupervisor()); } catch(e){ if(e?.status!==404 && !c) setError(e.message||'Unable to load industrial supervisor.'); } finally{ if(!c) setLoading(false);} })(); return ()=>{c=true;}; }, []);
  const rows = sup ? [['Name', [sup.firstName, sup.lastName].filter(Boolean).join(' ')],['Email', sup.email],['Phone Number', sup.phoneNumber],['Department', sup.department],['Company', sup.companyName]] : [];
  return (
    <DashboardLayout title="Industrial Supervisor" subtitle="Your assigned field/industrial supervisor">
      {loading && <div className="flex items-center justify-center py-12" role="status"><Loader2 className="w-5 h-5 text-teal-600 animate-spin" /><span className="ml-2 text-sm text-slate-500">Loading industrial supervisor...</span></div>}
      {error && <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-rose-900 text-sm"><AlertCircle className="w-5 h-5 text-rose-600 shrink-0" /><span className="font-medium">{error}</span></div>}
      {!loading && !error && !sup && <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-8 text-center"><UserCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" /><h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">No industrial supervisor assigned</h2><p className="text-sm text-slate-500 dark:text-slate-400">Your industrial supervisor details will appear here once assigned.</p></div>}
      {!loading && sup && <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-6"><h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4">Industrial Supervisor</h2><div className="grid grid-cols-1 md:grid-cols-2 gap-4">{rows.map(([label,value]) => (<div key={label} className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">{label}</p><p className="text-sm font-medium text-slate-900 dark:text-slate-100">{value || '—'}</p></div>))}</div></div>}
    </DashboardLayout>
  );
}
