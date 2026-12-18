import { render, screen } from '@testing-library/react';
import InternshipProgress from './InternshipProgress';

jest.mock('../services/api', () => ({ API_ROOT: '' }));

global.fetch = jest.fn();

function progressResponds(payload) {
  global.fetch.mockResolvedValue({
    ok: true,
    json: async () => payload,
  });
}

afterEach(() => {
  global.fetch.mockReset();
});

it('states the diary-count basis of the readiness milestones', async () => {
  progressResponds({ startDate: false, diaryCount: 6, midTerm: false, finalReport: false });

  render(<InternshipProgress />);

  expect(await screen.findByText(/Mid-Term Readiness \(5 diaries\)/)).toBeInTheDocument();
  expect(screen.getByText(/Final Report Readiness \(10 diaries\)/)).toBeInTheDocument();
  expect(screen.getByText(/Based on your start date and diary entries/)).toBeInTheDocument();
  expect(screen.getByText('50%')).toBeInTheDocument();
  expect(screen.getByText(/6 diary entries/)).toBeInTheDocument();
});

it('does not render the local-only task list on the Overview', async () => {
  progressResponds({ startDate: false, diaryCount: 0, midTerm: false, finalReport: false });

  render(<InternshipProgress />);

  await screen.findByText('Internship Readiness');
  expect(screen.queryByText('To Do List')).not.toBeInTheDocument();
  expect(screen.queryByPlaceholderText('Enter new task here')).not.toBeInTheDocument();
});
