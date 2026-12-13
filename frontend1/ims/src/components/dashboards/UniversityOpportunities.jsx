import { useCallback, useEffect, useState } from 'react';
import OpportunityForm from './OpportunityForm';
import OpportunityEvidence from './OpportunityEvidence';
import OpportunityHistory from './OpportunityHistory';
import { closeOpportunityShare, fetchSharedOpportunities, fetchUniversityOpportunities, fetchOpportunityReferralQueue, reviewOpportunityReferral, fetchOpportunityDetail } from '../../services/api';
import OpportunityDetailPanel from '../ui/OpportunityDetailPanel';

const readable = (value) => value?.replaceAll('_', ' ').toLowerCase() || 'Unknown';

/** University-owned R5 opportunities and their local publish/withdraw lifecycle. */
export default function UniversityOpportunities() {
  const [adverts, setAdverts] = useState([]);
  const [shares, setShares] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [details, setDetails] = useState({});

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [owned, shared, referralRows] = await Promise.all([
        fetchUniversityOpportunities(),
        fetchSharedOpportunities(),
        fetchOpportunityReferralQueue(),
      ]);
      setAdverts(owned);
      setShares(shared);
      setReferrals(referralRows);
    } catch (cause) {
      setError(cause.message || 'Could not load university opportunities.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const onSaved = async () => {
    setEditing(null);
    await refresh();
  };

  const suppress = async (advert) => {
    const reason = window.prompt('Reason for removing this opportunity from your students’ feed:');
    if (!reason?.trim()) return;
    try {
      await closeOpportunityShare(advert.id, reason.trim());
      await refresh();
    } catch (cause) {
      setError(cause.message || 'Could not suppress this opportunity.');
    }
  };

  const shareFor = (id) => shares.find((share) => share.vacancyId === id);

  const decideReferral = async (referral, decision) => {
    const note = window.prompt(decision === 'REJECTED' ? 'Reason for declining this referral:' : 'Note for the student (optional):');
    if (note === null || (decision === 'REJECTED' && !note.trim())) return;
    try {
      await reviewOpportunityReferral(referral.id, decision, note.trim());
      await refresh();
    } catch (cause) {
      setError(cause.message || 'Could not review this referral.');
    }
  };

  const toggleDetail = async (advertId) => {
    if (details[advertId]) {
      setDetails((current) => ({ ...current, [advertId]: null }));
      return;
    }
    try {
      const detail = await fetchOpportunityDetail(advertId);
      setDetails((current) => ({ ...current, [advertId]: detail }));
    }
    catch (cause) { setError(cause.message || 'Could not load advert details.'); }
  };

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Student opportunity referrals</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">Pending referrals are private to this university. Approval publishes them to eligible students here.</p>
        </div>
        {!loading && referrals.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No student referrals are waiting for review.</p> : referrals.map((referral) => (
          <article key={referral.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{referral.title} · {referral.externalOrgName}</h3><span className="text-xs">Deadline {referral.deadline}</span></div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{referral.description}</p>
            <p className="mt-2 break-words text-xs text-slate-500">Source: {referral.sourceReference}{referral.location ? ` · ${referral.location}` : ''}</p>
            {referral.note && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Student note: {referral.note}</p>}
            <div className="mt-4 flex gap-2"><button type="button" onClick={() => decideReferral(referral, 'APPROVED')} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white">Approve and publish</button><button type="button" onClick={() => decideReferral(referral, 'REJECTED')} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700">Decline</button></div>
          </article>
        ))}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Publish a university opportunity</h2>
        <p className="mt-1 mb-4 text-sm text-slate-600 dark:text-slate-400">Published opportunities are shared automatically with eligible students at this university.</p>
        <OpportunityForm defaultSourceKind="UNIVERSITY_SOURCED" sourceKindLocked onSaved={onSaved} />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">University opportunities</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">Manage your university’s adverts and their student visibility.</p>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {loading ? <p className="text-sm text-slate-500">Loading opportunities…</p> : adverts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No university-owned opportunities yet.</p>
        ) : adverts.map((advert) => {
          const share = shareFor(advert.id);
          return (
            <article key={advert.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              {editing?.id === advert.id ? (
                <>
                  <button type="button" onClick={() => setEditing(null)} className="mb-3 rounded-lg px-3 py-2 text-sm">Cancel edit</button>
                  <OpportunityForm initialOpportunity={advert} sourceKindLocked onSaved={onSaved} />
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-slate-100">{advert.title}</h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{advert.externalOrgName} · {advert.location || 'Location not specified'}</p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {readable(share?.status || advert.status)}
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{advert.description}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={() => toggleDetail(advert.id)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-700">{details[advert.id] ? 'Hide details' : 'Full details'}</button>
                    <button type="button" onClick={() => setEditing(advert)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-700">Edit</button>
                    {share?.status === 'SHARED' && <button type="button" onClick={() => suppress(advert)} className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-medium text-amber-800 dark:border-amber-800 dark:text-amber-300">Remove from student feed</button>}
                  </div>
                  {details[advert.id] && <OpportunityDetailPanel detail={details[advert.id]} />}
                  <details className="mt-4 text-sm">
                    <summary className="cursor-pointer font-medium">Evidence and history</summary>
                    <div className="mt-3 space-y-4"><OpportunityEvidence opportunityId={advert.id} /><OpportunityHistory opportunityId={advert.id} /></div>
                  </details>
                </>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
