import { useCallback, useEffect, useState } from 'react';
import { fetchMyOpportunities } from '../../services/api';
import OpportunityEvidence from './OpportunityEvidence';
import OpportunityForm from './OpportunityForm';

const STATUS_STYLE = {
  PENDING_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
  PUBLISHED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-800 border-rose-200',
  WITHDRAWN: 'bg-slate-100 text-slate-700 border-slate-200',
  CLOSED: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function CompanyOpportunityManager({ refreshToken = 0 }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);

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
                <button type="button" onClick={() => setEditing(editing?.id === item.id ? null : item)} className="text-xs font-bold text-teal-700 hover:underline">
                  {editing?.id === item.id ? 'Close edit' : 'Edit'}
                </button>
              </div>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">{item.description}</p>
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
