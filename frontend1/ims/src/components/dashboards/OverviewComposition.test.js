import { render, screen } from '@testing-library/react';
import OverviewSection from './OverviewSection';

jest.mock('../../context/StudentDataContext', () => ({
  STATUSES: ['Reviewed', 'Awaiting review'],
  REVIEWED: 'Reviewed',
  AWAITING_REVIEW: 'Awaiting review',
  isReviewed: (entry) => Boolean(entry?.universitySupervisorComment?.trim()),
  useStudentData: () => ({
    diaries: [
      { id: 1, date: '2026-01-05', dailyActivities: 'Filed report', universitySupervisorComment: 'Looks good' },
      { id: 2, date: '2026-01-06', dailyActivities: 'Lab work', universitySupervisorComment: '' },
    ],
    dailyProgress: [{ day: 'Monday', Reviewed: 1, 'Awaiting review': 1 }],
    statusTotals: { Reviewed: 1, 'Awaiting review': 1 },
    loading: false,
    error: '',
    reload: () => {},
  }),
}));

jest.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false }),
}));

test('Overview shows result-focused diary visuals only', () => {
  render(<OverviewSection />);

  expect(screen.getByText('Feedback Coverage')).toBeInTheDocument();
  expect(screen.getByText('Entries Needing Feedback')).toBeInTheDocument();
  expect(screen.queryByText('Level of Progress')).not.toBeInTheDocument();
  expect(screen.queryByText('Trend Across the Week')).not.toBeInTheDocument();
  expect(screen.queryByText('Overall Distribution')).not.toBeInTheDocument();
});
