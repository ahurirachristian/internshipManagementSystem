import { API_ROOT } from '../../services/api';

export default function OpportunityDetailPanel({ detail }) {
  const sections = [
    ['Responsibilities', detail.responsibilities], ['Expected deliverables', detail.deliverablesExpected],
    ['Benefits', detail.benefits], ['Required skills', detail.requiredSkills], ['Additional skills', detail.niceToHave],
    ['Tools and technologies', detail.toolsTechnologies], ['Safety notes', detail.safetyNotes],
    ['Eligibility', detail.eligibilityNotes], ['Application instructions', detail.applicationInstructions],
  ].filter(([, value]) => value);
  const logistics = [
    detail.startDate && `Starts ${detail.startDate}`, detail.endDate && `Ends ${detail.endDate}`,
    detail.durationWeeks && `${detail.durationWeeks} weeks`,
    detail.isPaid === true ? `Paid${detail.stipendAmount != null ? `: ${detail.stipendCurrency || ''} ${detail.stipendAmount}${detail.stipendPeriod ? ` / ${detail.stipendPeriod.toLowerCase()}` : ''}` : ''}`
      : detail.isPaid === false ? 'Unpaid' : null,
    [detail.city, detail.country].filter(Boolean).join(', '), detail.addressDetail,
  ].filter(Boolean);
  const contacts = [detail.contactPersonName, detail.contactRole, detail.contactEmail, detail.contactPhone,
    detail.applicationEmail, detail.applicationPhone, detail.applicationUrl].filter(Boolean);
  return (
    <section aria-label={`Full details for ${detail.title}`} className="mt-4 space-y-3 rounded-lg bg-slate-50 p-4 dark:bg-slate-800/50">
      {logistics.length > 0 && <p className="text-xs text-slate-700 dark:text-slate-200">{logistics.join(' · ')}</p>}
      {detail.safetyOrientationRequired && <p className="text-xs font-semibold text-amber-800">Site safety orientation is required.</p>}
      {sections.map(([label, value]) => <div key={label}><h4 className="text-xs font-bold">{label}</h4><p className="whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">{value}</p></div>)}
      {detail.requiredAttachments && <p className="text-xs"><strong>Requested documents:</strong> {detail.requiredAttachments}</p>}
      {detail.applicationRequiredDocuments && <div className="text-xs"><strong>Required uploads:</strong><ul className="ml-5 list-disc">{detail.applicationRequiredDocuments.split(/\r?\n/).map((label, index) => label.trim() && <li key={`${index}-${label}`}>{label.trim()}</li>)}</ul></div>}
      {detail.applicationQuestions && <div className="text-xs"><strong>Application questions:</strong><ol className="ml-5 list-decimal">{detail.applicationQuestions.split(/\r?\n/).filter(Boolean).map((question, index) => <li key={`${index}-${question}`}>{question}</li>)}</ol></div>}
      {contacts.length > 0 && <div><h4 className="text-xs font-bold">Contact and application</h4><p className="text-xs text-slate-600 dark:text-slate-300">{contacts.join(' · ')}</p></div>}
      {detail.attachments?.length > 0 && <div><h4 className="text-xs font-bold">Advert files</h4><ul className="mt-1 space-y-1">{detail.attachments.map((file) => <li key={file.id}><a className="text-xs text-teal-700 underline" href={`${API_ROOT}/api/opportunities/${file.id}/download`} target="_blank" rel="noreferrer">{file.originalFileName}</a></li>)}</ul></div>}
    </section>
  );
}
