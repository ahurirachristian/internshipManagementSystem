import { useEffect, useState } from 'react';
import {
  fetchOpportunityDistribution,
  fetchUniversities,
  offerToUniversities,
  transitionOpportunity,
} from '../../services/api';
import OpportunityHistory from './OpportunityHistory';

const readable = (value) => (value || 'UNKNOWN').replaceAll('_', ' ').toLowerCase();

export default function OpportunityDistribution() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [closingId, setClosingId] = useState(null);
  const [closureReason, setClosureReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [addingToId, setAddingToId] = useState(null);
  const [universities, setUniversities] = useState([]);
  const [selectedUniversityIds, setSelectedUniversityIds] = useState([]);
  const [offerNote, setOfferNote] = useState('');
  const [publishing, setPublishing] = useState(false);

  async function closeGlobally(opportunityId) {
    if (!closureReason.trim()) return;
    setSaving(true);
    setError('');
    try {
      await transitionOpportunity(opportunityId, 'CLOSED', closureReason.trim());
      setRows((current) => current.map((row) => row.opportunityId === opportunityId
        ? { ...row, opportunityStatus: 'CLOSED', studentFeedStatus: 'CLOSED' }
        : row));
      setClosingId(null);
      setClosureReason('');
    } catch (err) {
      setError(err.message || 'The opportunity could not be closed.');
    } finally {
      setSaving(false);
    }
  }

  async function openAdditionalRecipients(opportunityId) {
    setError('');
    setAddingToId(opportunityId);
    setSelectedUniversityIds([]);
    setOfferNote('');
    if (universities.length) return;
    try {
      const data = await fetchUniversities();
      setUniversities(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Could not load universities.');
      setAddingToId(null);
    }
  }

  async function publishToAdditionalRecipients(event, opportunityId) {
    event.preventDefault();
    if (!selectedUniversityIds.length) return;
    setPublishing(true);
    setError('');
    try {
      await offerToUniversities(opportunityId, selectedUniversityIds.map(Number), offerNote.trim());
      const refreshed = await fetchOpportunityDistribution();
      setRows(Array.isArray(refreshed) ? refreshed : []);
      setAddingToId(null);
      setSelectedUniversityIds([]);
      setOfferNote('');
    } catch (err) {
      setError(err.message || 'Could not publish to the selected universities.');
    } finally {
      setPublishing(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetchOpportunityDistribution()
      .then((data) => { if (!cancelled) setRows(Array.isArray(data) ? data : []); })
      .catch((cause) => { if (!cancelled) setError(cause.message || 'Could not load publication status.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <section className="space-y-4" aria-labelledby="distribution-heading">
      <div>
        <h2 id="distribution-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">Published opportunities by university</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Publication, university response, and student-feed status recorded for each recipient.</p>
      </div>
      {loading && <p role="status" className="text-sm text-slate-500">Loading publication records…</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {!loading && !error && rows.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">No opportunities have been sent to universities yet.</p>}
      {!loading && rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3">Opportunity</th>
                <th scope="col" className="px-4 py-3">University</th>
                <th scope="col" className="px-4 py-3">Publication</th>
                <th scope="col" className="px-4 py-3">Student feed</th>
                <th scope="col" className="px-4 py-3">Published</th>
                <th scope="col" className="px-4 py-3">University response</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((row, rowIndex) => {
                const isFirstRowForOpportunity = rows.findIndex(
                  (candidate) => candidate.opportunityId === row.opportunityId,
                ) === rowIndex;
                const alreadyPublishedIds = rows
                  .filter((candidate) => candidate.opportunityId === row.opportunityId)
                  .map((candidate) => String(candidate.universityId));
                const availableUniversities = universities.filter((university) =>
                  !alreadyPublishedIds.includes(String(university.universityId ?? university.id)));
                return (
                <tr key={row.offerId}>
                  <td className="px-4 py-3 align-top">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{row.title}</p>
                    {row.externalOrgName && <p className="mt-1 text-xs text-slate-500">{row.externalOrgName}</p>}
                    <p className="mt-1 text-xs text-slate-400">Opportunity #{row.opportunityId} · {readable(row.opportunityStatus)}</p>
                    {row.opportunityStatus === 'PUBLISHED' && (closingId === row.opportunityId
                      ? <form className="mt-2 grid gap-2" onSubmit={(event) => { event.preventDefault(); closeGlobally(row.opportunityId); }}>
                        <label className="text-xs font-medium">Global close reason<textarea required maxLength={500} value={closureReason} onChange={(event) => setClosureReason(event.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
                        <div className="flex gap-2"><button disabled={saving} className="rounded bg-rose-700 px-2 py-1 text-xs font-semibold text-white">{saving ? 'Closing…' : 'Confirm global close'}</button><button type="button" onClick={() => setClosingId(null)} className="rounded border px-2 py-1 text-xs">Cancel</button></div>
                      </form>
                      : <button type="button" onClick={() => { setClosingId(row.opportunityId); setClosureReason(''); }} className="mt-2 block text-xs font-semibold text-rose-700 hover:underline">Close for all universities</button>)}
                    {isFirstRowForOpportunity && row.opportunityStatus === 'PUBLISHED' && (addingToId === row.opportunityId
                      ? <form className="mt-3 grid gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700" onSubmit={(event) => publishToAdditionalRecipients(event, row.opportunityId)}>
                        <p className="text-xs font-semibold">Publish to additional universities</p>
                        {availableUniversities.length === 0
                          ? <p className="text-xs text-slate-500">All listed universities already received this opportunity.</p>
                          : <div className="grid max-h-40 gap-1 overflow-y-auto">
                            {availableUniversities.map((university) => {
                              const universityId = String(university.universityId ?? university.id);
                              return <label key={universityId} className="flex items-center gap-2 text-xs">
                                <input type="checkbox" checked={selectedUniversityIds.includes(universityId)} onChange={() => setSelectedUniversityIds((current) => current.includes(universityId) ? current.filter((id) => id !== universityId) : [...current, universityId])} />
                                {university.fullName || university.name || university.shortForm || `University ${universityId}`}
                              </label>;
                            })}
                          </div>}
                        <label className="text-xs">Optional note<textarea maxLength={500} value={offerNote} onChange={(event) => setOfferNote(event.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
                        <div className="flex gap-2"><button type="submit" disabled={publishing || !selectedUniversityIds.length} className="rounded bg-teal-700 px-2 py-1 text-xs font-semibold text-white">{publishing ? 'Publishing…' : 'Publish now'}</button><button type="button" disabled={publishing} onClick={() => setAddingToId(null)} className="rounded border px-2 py-1 text-xs">Cancel</button></div>
                      </form>
                      : <button type="button" onClick={() => openAdditionalRecipients(row.opportunityId)} className="mt-2 block text-xs font-semibold text-teal-700 hover:underline">Publish to more universities</button>)}
                    <OpportunityHistory opportunityId={row.opportunityId} />
                  </td>
                  <td className="px-4 py-3 align-top text-slate-700 dark:text-slate-300">
                    {row.universityName}{row.universityShortForm ? ` (${row.universityShortForm})` : ''}
                  </td>
                  <td className="px-4 py-3 align-top capitalize text-slate-700 dark:text-slate-300">{readable(row.publicationStatus)}</td>
                  <td className="px-4 py-3 align-top capitalize text-slate-700 dark:text-slate-300">
                    {readable(row.studentFeedStatus)}
                    {row.studentFeedClosedAt && <p className="mt-1 text-xs text-slate-500">Closed {new Date(row.studentFeedClosedAt).toLocaleString()}</p>}
                  </td>
                  <td className="px-4 py-3 align-top text-slate-700 dark:text-slate-300">{row.publishedAt ? new Date(row.publishedAt).toLocaleString() : '—'}</td>
                  <td className="px-4 py-3 align-top text-slate-700 dark:text-slate-300">
                    {row.universityRespondedAt ? new Date(row.universityRespondedAt).toLocaleString() : 'No response recorded'}
                    {row.universityResponseNote && <p className="mt-1 max-w-xs text-xs text-slate-500">{row.universityResponseNote}</p>}
                  </td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
