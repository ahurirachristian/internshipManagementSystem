import { useCallback, useEffect, useState } from 'react';
import { fetchManagedOpportunities } from '../../services/api';
import OpportunityEvidence from './OpportunityEvidence';
import OpportunityForm from './OpportunityForm';

export default function SuperAdminExternalOpportunities({ refreshToken = 0 }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchManagedOpportunities();
      setItems(Array.isArray(rows) ? rows : []);
      setError('');
    } catch (err) {
      setError(err.message || 'External adverts could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshToken]);

  return (
    <section className="mt-5 border-t border-teal-200 pt-5 dark:border-teal-900">
      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">External adverts managed by you</h3>
      {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
      {loading && <p role="status" className="mt-2 text-xs text-slate-500">Loading external adverts...</p>}
      {!loading && items.length === 0 && !error && <p className="mt-2 text-xs text-slate-500">No external adverts recorded yet.</p>}
      <ul className="mt-3 space-y-3" aria-label="External adverts managed by super admin">
        {items.map((item) => (
          <li key={item.id} className="rounded-xl border border-teal-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.title}</h4>
                <p className="mt-1 text-xs text-slate-500">{item.externalOrgName || 'External host'} · {item.status} · {item.verificationStatus}</p>
              </div>
              <button type="button" onClick={() => setEditing(editing?.id === item.id ? null : item)} className="text-xs font-bold text-teal-700 hover:underline">
                {editing?.id === item.id ? 'Close edit' : 'Edit advert'}
              </button>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">{item.description}</p>
            {item.sourceReference && <p className="mt-2 text-xs text-slate-500"><strong>Source record:</strong> {item.sourceReference}</p>}
            {item.verificationNote && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700"><strong>Verification note:</strong> {item.verificationNote}</p>}
            <OpportunityEvidence opportunityId={item.id} />
            {editing?.id === item.id && (
              <div className="mt-4 border-t border-slate-200 pt-4">
                <OpportunityForm initialOpportunity={item} onSaved={async () => { setEditing(null); await load(); }} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
