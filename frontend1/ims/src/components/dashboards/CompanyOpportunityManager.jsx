import { useCallback, useEffect, useState } from 'react';
import { fetchMyOpportunities, transitionOpportunity } from '../../services/api';
import OpportunityEvidence from './OpportunityEvidence';
import OpportunityForm from './OpportunityForm';
import OpportunityHistory from './OpportunityHistory';

const STATUS_STYLE = {
  PENDING_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
  PUBLISHED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-800 border-rose-200',
  WITHDRAWN: 'bg-slate-100 text-slate-700 border-slate-200',
  CLOSED: 'bg-slate-100 text-slate-700 border-slate-200',
  EXPIRED: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function CompanyOpportunityManager({ refreshToken = 0 }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [closing, setClosing] = useState(null);
  const [closureReason, setClosureReason] = useState('');
  const [savingClosure, setSavingClosure] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchMyOpportunities();
      setItems(Array.isArray(rows) ? rows : []);
      setError('');
    } catch (err) {
      setError(err.message || 'Your adverts could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  async function reportFilled(event) {
    event.preventDefault();
    if (!closing || !closureReason.trim()) return;
    setSavingClosure(true);
    setError('');
    try {
      await transitionOpportunity(closing.id, 'CLOSED', closureReason.trim());
      setClosing(null);
      setClosureReason('');
      await load();
    } catch (err) {
      setError(err.message || 'The advert could not be closed.');
    } finally {
      setSavingClosure(false);
    }
  }

  useEffect(() => { load(); }, [load, refreshToken]);

  return (
    <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">My adverts</h2>
        <p className="text-xs text-slate-500 mt-1">Track moderation status, review notes, and evidence. Material edits to a published advert return it to review.</p>
      </div>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {loading && <p role="status" className="text-sm text-slate-500">Loading adverts...</p>}
      {!loading && items.length === 0 && !error && <p className="text-sm text-slate-500">You have not submitted any adverts yet.</p>}
      <ul className="space-y-3" aria-label="My submitted adverts">
        {items.map((item) => (
          <li key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{item.externalOrgName || 'Company advert'}{item.deadline ? ` · Deadline ${item.deadline}` : ''}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${STATUS_STYLE[item.status] || STATUS_STYLE.PENDING_REVIEW}`}>
                  {item.status?.replaceAll('_', ' ') || 'Unknown'}
                </span>
                {item.status !== 'CLOSED' && item.status !== 'EXPIRED' && item.status !== 'WITHDRAWN' && <button type="button" onClick={() => setEditing(editing?.id === item.id ? null : item)} className="text-xs font-bold text-teal-700 hover:underline">
                  {editing?.id === item.id ? 'Close edit' : 'Edit'}
                </button>}
                {item.status === 'PUBLISHED' && <button type="button" onClick={() => { setClosing(item); setClosureReason(''); }} className="text-xs font-bold text-rose-700 hover:underline">Report filled / close</button>}
              </div>
            </div>
            {closing?.id === item.id && <form onSubmit={reportFilled} className="mt-3 grid gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3">
              <label className="text-xs font-semibold text-rose-900">Why is this advert closing? <textarea required maxLength={500} value={closureReason} onChange={(event) => setClosureReason(event.target.value)} className="mt-1 w-full rounded border p-2" placeholder="For example: all places have been filled outside the system." /></label>
              <div className="flex gap-2"><button disabled={savingClosure} className="rounded bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{savingClosure ? 'Closing…' : 'Confirm close'}</button><button type="button" onClick={() => setClosing(null)} className="rounded border px-3 py-1.5 text-xs">Cancel</button></div>
            </form>}
            <p className="mt-3 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">{item.description}</p>
            <OpportunityHistory opportunityId={item.id} />
            {item.reviewNote && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900"><strong>Review note:</strong> {item.reviewNote}</p>}
            {item.verificationNote && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700"><strong>Moderation note:</strong> {item.verificationNote}</p>}
            <OpportunityEvidence opportunityId={item.id} />
            {editing?.id === item.id && (
              <div className="mt-4 border-t border-slate-200 dark:border-slate-700 pt-4">
                <OpportunityForm initialOpportunity={item} onSaved={async () => { setEditing(null); await load(); }} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
