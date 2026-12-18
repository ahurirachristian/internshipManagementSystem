import { useCallback, useEffect, useState } from 'react';
import { Eye, Loader2, Pencil, Trash2, X } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';
import { CONTROL_CLASS } from '../ui/formControls';
import { useAuth } from '../../context/AuthContext';
import { createDiary, deleteDiary, fetchMyDiaries, updateDiary } from '../../services/api';

const emptyDiaryForm = () => ({
  date: new Date().toISOString().split('T')[0],
  dailyActivities: '',
  knowledgeAndSkillsGained: '',
  accomplishments: '',
  accountNumber: '',
  action: '',
  technologyTools: '',
});

const inputClass =
  'w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none transition-all shadow-xs font-medium';

const labelClass =
  'block text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-1.5';

const headerCellClass =
  'text-left text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 px-6 py-3 border-b border-slate-200 dark:border-slate-800 border border-l border-slate-200 dark:border-slate-800';

const bodyCellClass =
  'px-6 py-4 text-sm text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 border border-l border-slate-200 dark:border-slate-800 last:border-b-0';

function DetailBlock({ label, value, full = false }) {
  return (
    <div className={full ? 'md:col-span-2' : ''}>
      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
        {label}
      </span>
      <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 break-words">{value || '—'}</p>
    </div>
  );
}

export default function DayDiariesPage() {
  const { user } = useAuth();
  const [diaries, setDiaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewDiary, setViewDiary] = useState(null);
  const [diaryForm, setDiaryForm] = useState(emptyDiaryForm);
  const [editingDiaryId, setEditingDiaryId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');

  const loadDiaries = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMyDiaries();
      setDiaries(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Unable to load diary entries.');
      setDiaries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.username) {
      loadDiaries();
    }
  }, [loadDiaries, user?.username]);

  function setDiaryField(field, value) {
    setDiaryForm((current) => ({ ...current, [field]: value }));
  }

  async function handleDiarySubmit(event) {
    event.preventDefault();
    setFormError('');
    setNotice('');
    if (!diaryForm.date || !diaryForm.dailyActivities.trim()) {
      setFormError('Date and daily activities are required.');
      return;
    }

    setSaving(true);
    try {
      if (editingDiaryId) {
        await updateDiary(editingDiaryId, diaryForm);
        setNotice('Diary entry updated successfully.');
      } else {
        await createDiary(diaryForm);
        setNotice('Diary entry saved successfully.');
      }
      setDiaryForm(emptyDiaryForm());
      setEditingDiaryId(null);
      await loadDiaries();
    } catch (err) {
      setFormError(err.message || 'Unable to save diary entry.');
    } finally {
      setSaving(false);
    }
  }

  function startEditDiary(entry) {
    setDiaryForm({
      date: entry.date || '',
      dailyActivities: entry.dailyActivities || '',
      knowledgeAndSkillsGained: entry.knowledgeAndSkillsGained || '',
      accomplishments: entry.accomplishments || '',
      accountNumber: entry.accountNumber || '',
      action: entry.action || '',
      technologyTools: entry.technologyTools || '',
    });
    setEditingDiaryId(entry.id);
    setFormError('');
    setNotice('');
    setViewDiary(null);
  }

  function cancelEditDiary() {
    setDiaryForm(emptyDiaryForm());
    setEditingDiaryId(null);
    setFormError('');
  }

  async function handleDeleteDiary(id) {
    if (!window.confirm('Delete this diary entry?')) return;
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      await deleteDiary(id);
      setViewDiary(null);
      await loadDiaries();
      setNotice('Diary entry deleted successfully.');
    } catch (err) {
      setFormError(err.message || 'Unable to delete diary entry.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardLayout title="Day Diaries" subtitle={`Welcome, ${user?.username || ''}`}>
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-6">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
            {editingDiaryId ? 'Edit Day Diary Entry' : 'New Day Diary Entry'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            {editingDiaryId
              ? 'Update the activities and skills gained for this day.'
              : 'Record the activities and skills gained for a day.'}
          </p>

          {formError && (
            <div role="alert" className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-sm">
              {formError}
            </div>
          )}
          {notice && (
            <div role="status" className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-sm">
              {notice}
            </div>
          )}

          <form onSubmit={handleDiarySubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="diary-date" className={labelClass}>
                  Date <span className="text-rose-600" aria-hidden="true">*</span>
                </label>
                <input
                  id="diary-date"
                  type="date"
                  value={diaryForm.date}
                  onChange={(event) => setDiaryField('date', event.target.value)}
                  className={CONTROL_CLASS}
                />
              </div>
              <div>
                <label htmlFor="diary-account" className={labelClass}>Account Number</label>
                <input
                  id="diary-account"
                  type="text"
                  value={diaryForm.accountNumber}
                  onChange={(event) => setDiaryField('accountNumber', event.target.value)}
                  className={inputClass}
                  placeholder="Enter account number"
                />
              </div>
            </div>

            <div>
              <label htmlFor="diary-activities" className={labelClass}>
                Daily Activities <span className="text-rose-600" aria-hidden="true">*</span>
              </label>
              <textarea
                id="diary-activities"
                rows="4"
                value={diaryForm.dailyActivities}
                onChange={(event) => setDiaryField('dailyActivities', event.target.value)}
                className={`${inputClass} min-h-[80px] resize-y`}
              />
            </div>

            <div>
              <label htmlFor="diary-skills" className={labelClass}>Knowledge &amp; Skills Gained</label>
              <textarea
                id="diary-skills"
                rows="3"
                value={diaryForm.knowledgeAndSkillsGained}
                onChange={(event) => setDiaryField('knowledgeAndSkillsGained', event.target.value)}
                className={`${inputClass} min-h-[60px] resize-y`}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="diary-action" className={labelClass}>Action</label>
                <textarea
                  id="diary-action"
                  rows="3"
                  value={diaryForm.action}
                  onChange={(event) => setDiaryField('action', event.target.value)}
                  className={`${inputClass} min-h-[60px] resize-y`}
                  placeholder="Describe the action taken"
                />
              </div>
              <div>
                <label htmlFor="diary-tech" className={labelClass}>Technology / Tools Used</label>
                <textarea
                  id="diary-tech"
                  rows="3"
                  value={diaryForm.technologyTools}
                  onChange={(event) => setDiaryField('technologyTools', event.target.value)}
                  className={`${inputClass} min-h-[60px] resize-y`}
                  placeholder="List technologies or tools used"
                />
              </div>
            </div>

            <div>
              <label htmlFor="diary-accomplishments" className={labelClass}>Accomplishments</label>
              <textarea
                id="diary-accomplishments"
                rows="3"
                value={diaryForm.accomplishments}
                onChange={(event) => setDiaryField('accomplishments', event.target.value)}
                className={`${inputClass} min-h-[60px] resize-y`}
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              {editingDiaryId && (
                <button
                  type="button"
                  onClick={cancelEditDiary}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-300 dark:border-slate-700 transition-colors shadow-xs"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary disabled:opacity-50 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
              >
                {saving ? 'Saving...' : editingDiaryId ? 'Update Entry' : 'Save Entry'}
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">My Diary Entries</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              View, edit, and delete your submitted diary entries.
            </p>
          </div>

          {loading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-5 h-5 text-teal-600 animate-spin" />
              <span className="ml-2 text-sm text-slate-500">Loading entries...</span>
            </div>
          )}

          {error && (
            <div className="p-6">
              <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-sm">
                {error}
              </div>
            </div>
          )}

          {!loading && !error && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-200 dark:border-slate-800 min-w-[900px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/50">
                    <th scope="col" className={headerCellClass}>Date</th>
                    <th scope="col" className={headerCellClass}>Activities</th>
                    <th scope="col" className={headerCellClass}>Account Number</th>
                    <th scope="col" className={headerCellClass}>Action</th>
                    <th scope="col" className={headerCellClass}>Skills Gained</th>
                    <th scope="col" className={headerCellClass}>Remark</th>
                    <th scope="col" className={`${headerCellClass} text-center`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {diaries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 border border-l border-slate-200 dark:border-slate-800">
                        No diary entries yet. Add your first entry above.
                      </td>
                    </tr>
                  ) : (
                    diaries.map((entry) => (
                      <tr key={entry.id} className="border-b border-slate-200 dark:border-slate-800 last:border-b-0 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className={bodyCellClass}>{entry.date || '—'}</td>
                        <td className={bodyCellClass}>{entry.dailyActivities || '—'}</td>
                        <td className={bodyCellClass}>{entry.accountNumber || '—'}</td>
                        <td className={bodyCellClass}>{entry.action || '—'}</td>
                        <td className={bodyCellClass}>{entry.knowledgeAndSkillsGained || '—'}</td>
                        <td className={bodyCellClass}>{entry.supervisorFeedback || '—'}</td>
                        <td className={`${bodyCellClass} text-center`}>
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => setViewDiary(entry)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditDiary(entry)}
                              disabled={saving}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDiary(entry.id)}
                              disabled={saving}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {viewDiary && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setViewDiary(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="diary-details-title"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 id="diary-details-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Diary Entry Details
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Complete information for this diary entry.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewDiary(null)}
                aria-label="Close diary details"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <DetailBlock label="Date" value={viewDiary.date} />
                <DetailBlock label="Account Number" value={viewDiary.accountNumber} />
                <DetailBlock label="Status" value={viewDiary.status || 'PENDING'} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DetailBlock label="Student" value={viewDiary.studentName || viewDiary.studentNumber} />
                <DetailBlock label="Student Number" value={viewDiary.studentNumber} />
              </div>
              <div className="grid grid-cols-1 gap-4">
                <DetailBlock label="Activities" value={viewDiary.dailyActivities} full />
                <DetailBlock label="Action" value={viewDiary.action} full />
                <DetailBlock label="Skills Gained" value={viewDiary.knowledgeAndSkillsGained} full />
                <DetailBlock label="Tools/Technology Used" value={viewDiary.technologyTools} full />
                <DetailBlock label="Accomplishments" value={viewDiary.accomplishments} full />
                <DetailBlock label="Remark" value={viewDiary.supervisorFeedback} full />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <DetailBlock label="Industrial Supervisor Comment" value={viewDiary.industrialSupervisorComment} />
                <DetailBlock label="University Supervisor Comment" value={viewDiary.universitySupervisorComment} />
              </div>
            </div>
            <div className="p-6 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setViewDiary(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
