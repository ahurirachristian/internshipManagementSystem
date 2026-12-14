import { useState } from 'react';
import { fetchOpportunityHistory } from '../../services/api';

const label = (value) => (value ? String(value).replaceAll('_', ' ').toLowerCase() : 'Created');

export default function OpportunityHistory({ opportunityId }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || loaded || loading) return;
    setLoading(true);
    setError('');
    try {
      const result = await fetchOpportunityHistory(opportunityId);
      setRows(Array.isArray(result) ? result : []);
      setLoaded(true);
    } catch (err) {
      setError(err.message || 'Unable to load opportunity history.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-4 border-t border-slate-200 dark:border-slate-700 pt-3">
      <button type="button" onClick={toggle} aria-expanded={open} className="text-xs font-semibold text-teal-700 hover:text-teal-900 dark:text-teal-400">
        {open ? 'Hide history' : 'View history'}
      </button>
      {open && (
        <div className="mt-3" aria-live="polite">
          {loading && <p role="status" className="text-xs text-slate-500">Loading history…</p>}
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
          {!loading && !error && rows.length === 0 && loaded && (
            <p className="text-xs text-slate-500">No history has been recorded yet.</p>
          )}
          {rows.length > 0 && (
            <ol className="space-y-2 border-l border-slate-200 dark:border-slate-700 pl-3">
              {rows.map((row) => (
                <li key={row.id} className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold">{label(row.fromStatus)} → {label(row.toStatus)}</span>
                  {row.relayType && <span> · {label(row.relayType)} relay</span>}
                  <time className="block text-[10px] text-slate-400">
                    {row.changedAt ? new Date(row.changedAt).toLocaleString() : ''}
                  </time>
                  {row.reason && <p className="mt-1 text-xs text-slate-500">Reason: {row.reason}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
