import { useEffect, useState } from 'react';
import { fetchOpportunityAttachments, downloadOpportunityAttachment } from '../../services/api';

const formatSize = (size) => {
  if (!Number.isFinite(Number(size))) return '';
  return `${Math.max(1, Math.round(Number(size) / 1024))} KB`;
};

export default function OpportunityEvidence({ opportunityId }) {
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchOpportunityAttachments(opportunityId)
      .then((rows) => { if (active) setFiles(Array.isArray(rows) ? rows : []); })
      .catch((err) => { if (active) setError(err.message || 'Evidence could not be loaded.'); });
    return () => { active = false; };
  }, [opportunityId]);

  return (
    <section className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-4" aria-label="Advert evidence">
      <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">Supporting evidence</h3>
      {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
      {!error && files.length === 0 && <p className="mt-2 text-xs text-slate-500">No evidence attached.</p>}
      {files.length > 0 && (
        <ul className="mt-2 space-y-2">
          {files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-700 dark:text-slate-300">
                {file.originalFileName} <span className="text-slate-400">({formatSize(file.fileSize)})</span>
              </span>
              <button
                type="button"
                className="font-semibold text-teal-700 hover:underline dark:text-teal-300"
                onClick={() => downloadOpportunityAttachment(file.id, file.originalFileName).catch((err) => setError(err.message || 'Download failed.'))}
              >Download</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
