import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle } from 'lucide-react';
import {
  applyToVacancy,
  fetchApplications,
  fetchOpportunityFeed,
  fetchOpportunityDetail,
  fetchMyOpportunityReferrals,
  submitOpportunityReferral,
  fetchApplicationTimeline,
  API_ROOT,
} from '../../services/api';
import OpportunityCard from '../ui/OpportunityCard';
import OpportunityHistory from './OpportunityHistory';
import { CONTROL_CLASS } from '../ui/formControls';
import OpportunityDetailPanel from '../ui/OpportunityDetailPanel';

/**
 * S7.2 (opportunity plan §8.8): the student's opportunity tab — the scoped
 * S6.4 feed, rendered through the S7.1 card, replacing
 * `VacanciesSection`'s role in the dashboard.
 *
 * <p>The load path *is* the security change: this section calls
 * `GET /api/opportunities`, which the server scopes to my university's live
 * shares. Legacy vacancy-read endpoints are restricted to super admins and
 * cannot serve as a student-feed source (D1).
 *
 * <p>Two server rules shape the UI rather than the reverse (kept from
 * PC9/VacanciesSection):
 *
 * <ul>
 *   <li><b>One application per vacancy</b> — the feed's `applied` flag hides
 *       the button once filed, so the student never earns the 409.</li>
 *   <li><b>The feed only carries live, published, in-audience adverts</b> —
 *       closed shares and withdrawn adverts never arrive, so Apply can only
 *       ever appear on something the server still accepts. Both rules are
 *       re-checked server-side regardless; this is courtesy, not security.</li>
 * </ul>
 */
export default function OpportunitiesSection() {
  const [feed, setFeed] = useState([]);
  const [applications, setApplications] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [referralForm, setReferralForm] = useState({ title: '', description: '', externalOrgName: '', location: '', deadline: '', sourceReference: '', note: '' });
  const [submittingReferral, setSubmittingReferral] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [applyingId, setApplyingId] = useState(null);
  const [details, setDetails] = useState({});
  const [detailError, setDetailError] = useState('');
  const [loadingDetailId, setLoadingDetailId] = useState(null);
  const [applyDraft, setApplyDraft] = useState(null);
  const [packetNote, setPacketNote] = useState('');
  const [packetAnswers, setPacketAnswers] = useState([]);
  const [packetFiles, setPacketFiles] = useState({});
  const [applicationTimelines, setApplicationTimelines] = useState({});

  const loadAll = useCallback(async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [feedRows, applicationRows, referralRows] = await Promise.all([
        fetchOpportunityFeed(),
        fetchApplications(),
        fetchMyOpportunityReferrals(),
      ]);
      setFeed(Array.isArray(feedRows) ? feedRows : []);
      setApplications(Array.isArray(applicationRows) ? applicationRows : []);
      setReferrals(Array.isArray(referralRows) ? referralRows : []);
    } catch (err) {
      setError(err.message || 'Unable to load opportunities.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleApply(item) {
    setError('');
    try {
      const detail = details[item.id] || await fetchOpportunityDetail(item.id);
      setDetails((current) => ({ ...current, [item.id]: detail }));
      const required = (detail.applicationRequiredDocuments || '').split(/\r?\n/).map((part) => part.trim()).filter(Boolean);
      const questions = (detail.applicationQuestions || '').split(/\r?\n/).map((question) => question.trim()).filter(Boolean);
      setApplyDraft({ item, required, questions });
      setPacketFiles({});
      setPacketNote('');
      setPacketAnswers(questions.map(() => ''));
    } catch (err) {
      setError(err.message || 'Unable to load application requirements.');
    }
  }

  async function submitApplication(event) {
    event.preventDefault();
    if (!applyDraft) return;
    setApplyingId(applyDraft.item.id);
    setError('');
    setNotice('');
    try {
      const documents = applyDraft.required.map((label) => ({ label, file: packetFiles[label] }));
      await applyToVacancy(applyDraft.item.id, packetNote, packetAnswers, documents);
      setNotice(`Application submitted for "${applyDraft.item.title}".`);
      setApplyDraft(null);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Unable to submit your application.');
    } finally {
      setApplyingId(null);
    }
  }

  async function toggleApplicationTimeline(applicationId) {
    if (applicationTimelines[applicationId]) {
      setApplicationTimelines((current) => ({ ...current, [applicationId]: null }));
      return;
    }
    try {
      const rows = await fetchApplicationTimeline(applicationId);
      setApplicationTimelines((current) => ({ ...current, [applicationId]: rows }));
    } catch (err) {
      setError(err.message || 'Unable to load application history.');
    }
  }

  async function toggleDetails(item) {
    if (details[item.id]) {
      setDetails((current) => ({ ...current, [item.id]: null }));
      return;
    }
    setLoadingDetailId(item.id);
    setDetailError('');
    try {
      const detail = await fetchOpportunityDetail(item.id);
      setDetails((current) => ({ ...current, [item.id]: detail }));
    } catch (err) {
      setDetailError(err.message || 'Unable to load opportunity details.');
    } finally {
      setLoadingDetailId(null);
    }
  }

  async function handleReferralSubmit(event) {
    event.preventDefault();
    setSubmittingReferral(true);
    setError('');
    setNotice('');
    try {
      await submitOpportunityReferral(referralForm);
      setReferralForm({ title: '', description: '', externalOrgName: '', location: '', deadline: '', sourceReference: '', note: '' });
      setNotice('Your opportunity referral was sent privately to your university for review.');
      setReferrals(await fetchMyOpportunityReferrals());
    } catch (err) {
      setError(err.message || 'Unable to submit your referral.');
    } finally {
      setSubmittingReferral(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12" role="status">
        <div className="w-5 h-5 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
        <span className="ml-2 text-sm text-slate-500">Loading opportunities...</span>
      </div>
    );
  }

  const appliedVacancyIds = new Set(
    applications.map((application) => String(application.vacancyId)),
  );

  return (
    <div className="space-y-6">
      {applyDraft && (
        <section role="dialog" aria-modal="true" aria-labelledby="application-packet-title" className="rounded-xl border border-teal-200 bg-white p-5 shadow-sm dark:bg-slate-900">
          <h2 id="application-packet-title" className="text-lg font-bold">Apply for {applyDraft.item.title}</h2>
          <p className="mb-4 mt-1 text-xs text-slate-500">Submit your statement and every document required by this advert. The packet is visible only to you and its authorized reviewer.</p>
          <form onSubmit={submitApplication} className="grid gap-3">
            <label className="text-sm font-medium">Application statement (optional)
              <textarea maxLength={10000} value={packetNote} onChange={(event) => setPacketNote(event.target.value)} className={`${CONTROL_CLASS} mt-1 min-h-24`} />
            </label>
            {applyDraft.questions.map((question, index) => (
              <label key={`${index}-${question}`} className="text-sm font-medium">{question} <span className="text-rose-600">(required)</span>
                <textarea required maxLength={5000} value={packetAnswers[index] || ''} onChange={(event) => setPacketAnswers((current) => current.map((answer, answerIndex) => answerIndex === index ? event.target.value : answer))} className={`${CONTROL_CLASS} mt-1 min-h-20`} />
              </label>
            ))}
            {applyDraft.required.length > 0 ? applyDraft.required.map((label) => (
              <label key={label} className="text-sm font-medium">{label} <span className="text-rose-600">(required)</span>
                <input required type="file" aria-label={label} onChange={(event) => setPacketFiles((current) => ({ ...current, [label]: event.target.files?.[0] }))} className={`${CONTROL_CLASS} mt-1`} />
              </label>
            )) : <p className="text-xs text-slate-500">This advert has no required document checklist.</p>}
            <div className="flex gap-2">
              <button disabled={applyingId === applyDraft.item.id} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{applyingId === applyDraft.item.id ? 'Submitting…' : 'Submit application'}</button>
              <button type="button" onClick={() => setApplyDraft(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            </div>
          </form>
        </section>
      )}
      {notice && (
        <div role="status" className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-emerald-950 text-sm">
          <CheckCircle className="w-5 h-5 text-emerald-700 shrink-0" />
          <span className="font-medium">{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-rose-900 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-700 shrink-0" />
          <span className="font-medium">{error}</span>
        </div>
      )}

      <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-6">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">Refer an opportunity</h2>
        <p className="text-xs text-slate-500 mb-4">Your referral is visible only to you and your university reviewers until they approve it.</p>
        <form onSubmit={handleReferralSubmit} className="grid gap-3 md:grid-cols-2">
          <input required maxLength={200} aria-label="Opportunity title" placeholder="Opportunity title" value={referralForm.title} onChange={(e) => setReferralForm({ ...referralForm, title: e.target.value })} className={CONTROL_CLASS} />
          <input required maxLength={200} aria-label="Organization" placeholder="Organization" value={referralForm.externalOrgName} onChange={(e) => setReferralForm({ ...referralForm, externalOrgName: e.target.value })} className={CONTROL_CLASS} />
          <input aria-label="Location" placeholder="Location (optional)" value={referralForm.location} onChange={(e) => setReferralForm({ ...referralForm, location: e.target.value })} className={CONTROL_CLASS} />
          <label className="text-xs text-slate-600 dark:text-slate-300">Application deadline<input required type="date" min={new Date().toISOString().slice(0, 10)} value={referralForm.deadline} onChange={(e) => setReferralForm({ ...referralForm, deadline: e.target.value })} className={CONTROL_CLASS} /></label>
          <textarea required aria-label="Opportunity details" placeholder="Opportunity details" value={referralForm.description} onChange={(e) => setReferralForm({ ...referralForm, description: e.target.value })} className={`${CONTROL_CLASS} md:col-span-2 min-h-24`} />
          <input required maxLength={500} aria-label="Source or advert link" placeholder="Source or advert link / where you found it" value={referralForm.sourceReference} onChange={(e) => setReferralForm({ ...referralForm, sourceReference: e.target.value })} className={`${CONTROL_CLASS} md:col-span-2`} />
          <textarea maxLength={500} aria-label="Note to university" placeholder="Why might this suit students? (optional)" value={referralForm.note} onChange={(e) => setReferralForm({ ...referralForm, note: e.target.value })} className={`${CONTROL_CLASS} md:col-span-2`} />
          <button disabled={submittingReferral} className="justify-self-start rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{submittingReferral ? 'Sending…' : 'Send to university review'}</button>
        </form>
        <div className="mt-5 space-y-2" aria-label="My opportunity referrals">
          <h3 className="text-sm font-semibold">My referrals</h3>
          {referrals.length === 0 ? <p className="text-xs text-slate-500">You have not referred an opportunity yet.</p> : referrals.map((referral) => (
            <article key={referral.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{referral.title} · {referral.externalOrgName}</strong><span className="text-xs font-semibold">{referral.status}</span></div>
              {referral.reviewNote && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">University note: {referral.reviewNote}</p>}
              {referral.vacancyId && <p className="mt-1 text-xs text-emerald-700">Approved and published to eligible students.</p>}
            </article>
          ))}
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-6">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
          Opportunities shared with you
        </h2>
        <p className="text-xs text-slate-500 mb-5">
          Internship roles your university shared, matching your programme and year.
        </p>

        {feed.length === 0 ? (
          <p className="text-sm text-slate-500">
            No opportunities have been shared with you yet.
          </p>
        ) : (
          <ul aria-label="Opportunities shared with you" className="space-y-4">
            {feed.map((item) => {
              const alreadyApplied = item.applied
                || appliedVacancyIds.has(String(item.id));
              return (
                <li key={`${item.shareId ?? 'share'}-${item.id}`}>
                  <OpportunityCard opportunity={item} audience="STUDENT">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button type="button" onClick={() => toggleDetails(item)} disabled={loadingDetailId === item.id}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">
                        {loadingDetailId === item.id ? 'Loading…' : details[item.id] ? 'Hide details' : 'Full details'}
                      </button>
                      <button
                        type="button"
                        disabled={alreadyApplied || applyingId === item.id}
                        onClick={() => handleApply(item)}
                        aria-label={`Apply for ${item.title}`}
                        className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-teal-700"
                      >
                        {alreadyApplied ? 'Applied' : applyingId === item.id ? 'Loading…' : 'Apply'}
                      </button>
                    </div>
                    {detailError && <p role="alert" className="mt-2 text-xs text-rose-700">{detailError}</p>}
                    {details[item.id] && <OpportunityDetailPanel detail={details[item.id]} />}
                    <OpportunityHistory opportunityId={item.id} />
                  </OpportunityCard>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-6">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">My applications</h2>
        <p className="text-xs text-slate-500 mb-5">Every application you have submitted, and where it stands.</p>

        {applications.length === 0 ? (
          <p className="text-sm text-slate-500">You have not applied to any opportunity yet.</p>
        ) : (
          <ul aria-label="My applications" className="space-y-3">
            {applications.map((application) => (
              <li
                key={application.id}
                className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4 border border-slate-200 dark:border-slate-800"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {application.vacancyTitle || `Vacancy #${application.vacancyId}`}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Submitted {application.createdAt ? String(application.createdAt).slice(0, 10) : '—'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {application.status}
                </span>
                <div className="w-full text-xs">
                  {application.note && <p className="mb-1 text-slate-600">Your statement: {application.note}</p>}
                  {(application.answers || []).map((answer, index) => <p key={`${index}-${answer.question}`} className="mb-1 text-slate-600"><strong>{answer.question}</strong> {answer.answer}</p>)}
                  {(application.documents || []).map((document) => (
                    <a key={document.id} className="mr-3 text-teal-700 underline" href={`${API_ROOT}/api/applications/${application.id}/documents/${document.id}/download`}>{document.documentLabel}: {document.originalFileName}</a>
                  ))}
                  <button type="button" className="ml-2 text-teal-700 underline" onClick={() => toggleApplicationTimeline(application.id)}>{applicationTimelines[application.id] ? 'Hide history' : 'Application history'}</button>
                  {applicationTimelines[application.id] && <ol className="mt-2 space-y-1">{applicationTimelines[application.id].map((event, index) => <li key={`${event.changedAt}-${index}`}>{event.fromStatus ? `${event.fromStatus} → ` : ''}{event.toStatus} · {event.actorRole} · {String(event.changedAt).replace('T', ' ')}{event.reason ? ` · ${event.reason}` : ''}</li>)}</ol>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
