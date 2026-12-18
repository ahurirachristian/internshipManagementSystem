import { useMemo, useState } from 'react';
import {
  FolderOpen, Loader2, CheckCircle, Clock, PieChart, ListTodo,
} from 'lucide-react';
import { useStudentData, STATUSES, REVIEWED, AWAITING_REVIEW, isReviewed } from '../../context/StudentDataContext';
import { useTheme } from '../../context/ThemeContext';
import { STATUS_COLORS, STATUS_COLORS_DARK } from '../../charts/colors';
import { DonutChart } from '../../charts/ProgressCharts';

const STATUS_LABEL = {
  [REVIEWED]: 'Feedback received',
  [AWAITING_REVIEW]: 'Awaiting feedback',
};

const REVIEW_STATE = {
  [REVIEWED]: { cls: 'bg-reviewed-bg text-reviewed-text', label: STATUS_LABEL[REVIEWED] },
  [AWAITING_REVIEW]: { cls: 'bg-awaiting-bg text-awaiting-text', label: STATUS_LABEL[AWAITING_REVIEW] },
};

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function summarize(entry) {
  return entry.dailyActivities || entry.accomplishments || entry.knowledgeAndSkillsGained || 'Diary entry';
}

function DiaryList({ diaries }) {
  const [activeTab, setActiveTab] = useState('awaiting');

  const counts = useMemo(() => ({
    awaiting: diaries.filter((d) => !isReviewed(d)).length,
    reviewed: diaries.filter(isReviewed).length,
    all: diaries.length,
  }), [diaries]);

  const visible = useMemo(() => {
    if (activeTab === 'reviewed') return diaries.filter(isReviewed);
    if (activeTab === 'awaiting') return diaries.filter((d) => !isReviewed(d));
    return diaries;
  }, [diaries, activeTab]);

  const tabs = [
    { key: 'awaiting', label: STATUS_LABEL[AWAITING_REVIEW] },
    { key: 'reviewed', label: STATUS_LABEL[REVIEWED] },
    { key: 'all', label: 'All entries' },
  ];

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border ${
              activeTab === tab.key
                ? 'bg-primary/10 border-primary text-primary'
                : 'bg-slate-100 border-transparent text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>{tab.label}</span>
            <span className={`px-2 rounded-full text-[11px] font-extrabold ${
              activeTab === tab.key ? 'bg-primary text-white' : 'bg-white text-slate-600 border border-slate-200'
            }`}>
              {counts[tab.key]}
            </span>
          </button>
        ))}
      </div>
      <ul className="grid gap-2.5">
        {visible.slice(0, 8).map((entry) => {
          const state = isReviewed(entry) ? REVIEWED : AWAITING_REVIEW;
          return (
            <li
              key={entry.id}
              className="flex items-start justify-between gap-4 px-4 py-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
            >
              <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                <p className="text-sm text-slate-900 dark:text-slate-100 font-medium leading-snug">{summarize(entry)}</p>
                <span className={`self-start px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${REVIEW_STATE[state].cls}`}>
                  {REVIEW_STATE[state].label}
                </span>
              </div>
              <div className="text-xs text-slate-500 font-semibold whitespace-nowrap pt-1">{formatDate(entry.date)}</div>
            </li>
          );
        })}
        {visible.length === 0 && (
          <li className="text-center text-sm text-slate-500 py-8">No diary entries in this view.</li>
        )}
      </ul>
    </div>
  );
}

function ChartSkeleton() {
  return (
    <div className="flex h-72 items-end gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 animate-pulse" aria-hidden="true">
      {[45, 70, 55, 85, 40, 65].map((h, i) => (
        <div key={i} className="flex-1 rounded-xl bg-slate-200 dark:bg-slate-700" style={{ height: `${h}%` }}></div>
      ))}
    </div>
  );
}

function Card({ children, className = '' }) {
  return (
    <div className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 ${className}`}>
      {children}
    </div>
  );
}

function CardHeader({ title, subtitle, icon: Icon, iconCls = 'bg-primary/15 text-primary' }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
      {Icon && (
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconCls}`}>
          <Icon className="w-5 h-5" />
        </div>
      )}
    </div>
  );
}

export default function OverviewSection({ showError = true }) {
  const { diaries, dailyProgress, statusTotals, loading, error, reload } = useStudentData();
  const { isDark } = useTheme();

  const totalEntries = diaries.length;
  const thisWeek = dailyProgress.reduce(
    (sum, day) => sum + day[REVIEWED] + day[AWAITING_REVIEW],
    0,
  );

  const kpis = [
    { label: 'Total Entries', value: totalEntries, icon: FolderOpen, iconCls: 'bg-primary/15 text-primary' },
    { label: 'Awaiting feedback', value: statusTotals[AWAITING_REVIEW], icon: Loader2, iconCls: 'bg-awaiting-bg text-awaiting-text' },
    { label: 'Feedback received', value: statusTotals[REVIEWED], icon: CheckCircle, iconCls: 'bg-reviewed-bg text-reviewed-text' },
    { label: 'This Week', value: thisWeek, icon: Clock, iconCls: 'bg-info-bg text-info-text' },
  ];

  return (
    <div className="grid gap-5">
      <div
        className="rounded-2xl p-7 text-white shadow-lg"
        style={{ background: 'linear-gradient(135deg, var(--primary-color), var(--accent-color))' }}
      >
        <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
          <div>
            <h2 className="text-2xl font-bold">Internship Feedback</h2>
            <p className="text-sm text-white/75 mt-1">Your diary review outcomes</p>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="bg-white/95 rounded-2xl p-4 flex items-center gap-3 shadow-sm hover:shadow-md transition-shadow">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${kpi.iconCls}`}>
                <kpi.icon className="w-5 h-5" />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</span>
                <span className="text-2xl font-extrabold text-slate-900 leading-tight">{kpi.value.toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showError && error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger-border bg-danger-bg px-5 py-4 text-sm text-danger-text">
          <span>{error}</span>
          <button
            type="button"
            onClick={reload}
            className="rounded-lg border border-danger-border bg-white px-3 py-1.5 text-xs font-bold text-danger-text hover:bg-danger-bg"
          >
            Try again
          </button>
        </div>
      )}

      <Card className="lg:col-span-2">
        <CardHeader
          title="Feedback Coverage"
          subtitle="Diary entries where your university supervisor left feedback"
          icon={PieChart}
          iconCls="bg-reviewed-bg text-reviewed-text"
        />
        {loading ? <ChartSkeleton /> : (
          <DonutChart
            entries={STATUSES.map((key) => ({
              key: STATUS_LABEL[key],
              value: statusTotals[key] ?? 0,
              color: (isDark ? STATUS_COLORS_DARK : STATUS_COLORS)[key],
            }))}
            centerLabel="total entries"
            isDark={isDark}
          />
        )}
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader
          title="Entries Needing Feedback"
          subtitle="Diary entries waiting for university supervisor feedback"
          icon={ListTodo}
          iconCls="bg-awaiting-bg text-awaiting-text"
        />
        {loading ? <ChartSkeleton /> : <DiaryList diaries={diaries} />}
      </Card>
    </div>
  );
}
