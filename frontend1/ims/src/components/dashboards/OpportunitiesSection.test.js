/**
 * S7.2 (opportunity plan §8.8): the student's opportunity tab.
 *
 * Two claims, both asserted from the outside: the tab renders the *scoped*
 * S6.4 feed (share note, zero-filled counts, Apply honouring the server's
 * `applied` flag) and calls the scoped opportunity-feed API.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import OpportunitiesSection from './OpportunitiesSection';

jest.mock('../../services/api', () => ({
  fetchOpportunityFeed: jest.fn(),
  fetchOpportunityDetail: jest.fn(),
  fetchApplications: jest.fn(),
  applyToVacancy: jest.fn(),
  fetchMyOpportunityReferrals: jest.fn(),
  submitOpportunityReferral: jest.fn(),
}));

const {
  fetchOpportunityFeed,
  fetchOpportunityDetail,
  fetchApplications,
  applyToVacancy,
  fetchMyOpportunityReferrals,
  submitOpportunityReferral,
} = require('../../services/api');

const FEED = [
  {
    id: 4,
    shareId: 41,
    title: 'Frontend intern',
    description: 'Build components with the team.',
    location: 'Kampala',
    deadline: '2026-12-31',
    status: 'PUBLISHED',
    externalOrgName: 'Kololo Labs',
    workMode: 'HYBRID',
    shareNote: 'Shared with the ICT cohort',
    sharedAt: '2026-10-01T09:00:00',
    applied: false,
    applicationCount: 0,
  },
  {
    id: 5,
    shareId: 42,
    title: 'Data intern',
    description: 'Clean and chart programme data.',
    location: 'Kampala',
    deadline: '2026-11-30',
    status: 'PUBLISHED',
    externalOrgName: null,
    workMode: 'ONSITE',
    shareNote: null,
    sharedAt: '2026-10-02T09:00:00',
    applied: true,
    applicationCount: 2,
  },
];

describe('OpportunitiesSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchApplications.mockResolvedValue([]);
    fetchMyOpportunityReferrals.mockResolvedValue([]);
    fetchOpportunityDetail.mockResolvedValue({ requiredAttachments: '' });
  });

  test('renders the scoped feed returned by the opportunity endpoint', async () => {
    fetchOpportunityFeed.mockResolvedValue(FEED);
    render(<OpportunitiesSection />);

    expect(await screen.findByText('Frontend intern')).toBeInTheDocument();
    expect(screen.getByText('Data intern')).toBeInTheDocument();
    expect(fetchOpportunityFeed).toHaveBeenCalledTimes(1);

    // Feed-specific context the legacy list never had.
    expect(screen.getByText(/Shared with the ICT cohort/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply for Frontend intern' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Apply for Data intern' })).toBeDisabled();
  });

  test('applying through a feed item refreshes and shows the Applied state', async () => {
    fetchOpportunityFeed
      .mockResolvedValueOnce(FEED)
      .mockResolvedValueOnce(FEED.map((item) => (item.id === 4 ? { ...item, applied: true } : item)));
    applyToVacancy.mockResolvedValue({ id: 90, status: 'SUBMITTED' });
    render(<OpportunitiesSection />);

    fireEvent.click(await screen.findByRole('button', { name: 'Apply for Frontend intern' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Submit application' }));

    expect(await screen.findByText('Application submitted for "Frontend intern".')).toBeInTheDocument();
    expect(applyToVacancy).toHaveBeenCalledWith(4, '', [], []);
    // The feed is reloaded so `applied` comes back from the server, not from hope.
    expect(fetchOpportunityFeed).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Apply for Frontend intern' })).toBeDisabled();
  });

  test('zero-filled feed metadata renders as zero, never interpolated', async () => {
    fetchOpportunityFeed.mockResolvedValue([FEED[0]]);
    render(<OpportunitiesSection />);

    expect(await screen.findByText('Frontend intern')).toBeInTheDocument();
    expect(screen.getByText('0 applicants')).toBeInTheDocument();
  });

  test('student can open safe full advert details', async () => {
    fetchOpportunityFeed.mockResolvedValue([FEED[0]]);
    fetchOpportunityDetail.mockResolvedValue({
      id: 4, title: 'Frontend intern', responsibilities: 'Build features.',
      durationWeeks: 12, safetyOrientationRequired: true,
      contactEmail: 'jobs@example.test', attachments: [],
    });
    render(<OpportunitiesSection />);

    fireEvent.click(await screen.findByRole('button', { name: 'Full details' }));
    expect(await screen.findByText('Build features.')).toBeInTheDocument();
    expect(screen.getByText('12 weeks')).toBeInTheDocument();
    expect(screen.getByText('Site safety orientation is required.')).toBeInTheDocument();
    expect(screen.getByText(/jobs@example.test/)).toBeInTheDocument();
    expect(fetchOpportunityDetail).toHaveBeenCalledWith(4);
  });

  test('my applications render the server-side state verbatim', async () => {
    fetchOpportunityFeed.mockResolvedValue([]);
    fetchApplications.mockResolvedValue([
      {
        id: 90,
        vacancyId: 4,
        vacancyTitle: 'Frontend intern',
        status: 'SUBMITTED',
        createdAt: '2026-10-03T09:00:00',
      },
    ]);
    render(<OpportunitiesSection />);

    expect(await screen.findByText('No opportunities have been shared with you yet.'))
      .toBeInTheDocument();
    expect(screen.getByText('Frontend intern')).toBeInTheDocument();
    expect(screen.getByText('SUBMITTED')).toBeInTheDocument();
    expect(screen.getByText(/Submitted 2026-10-03/)).toBeInTheDocument();
  });

  test('student referral is submitted privately and appears in my referrals', async () => {
    fetchOpportunityFeed.mockResolvedValue([]);
    fetchMyOpportunityReferrals.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: 71, title: 'Backend intern', externalOrgName: 'Example Labs', status: 'PENDING' },
    ]);
    submitOpportunityReferral.mockResolvedValue({ id: 71 });
    render(<OpportunitiesSection />);

    fireEvent.change(await screen.findByRole('textbox', { name: 'Opportunity title' }), { target: { value: 'Backend intern' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Organization' }), { target: { value: 'Example Labs' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Opportunity details' }), { target: { value: 'Build APIs.' } });
    fireEvent.change(screen.getByLabelText('Application deadline'), { target: { value: '2027-01-30' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Source or advert link' }), { target: { value: 'https://example.org/job' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send to university review' }));

    expect(await screen.findByText('Your opportunity referral was sent privately to your university for review.')).toBeInTheDocument();
    expect(await screen.findByText('Backend intern · Example Labs')).toBeInTheDocument();
    expect(submitOpportunityReferral).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Backend intern', externalOrgName: 'Example Labs', sourceReference: 'https://example.org/job',
    }));
  });

  test('a failed feed load is shown verbatim', async () => {
    fetchOpportunityFeed.mockRejectedValue(new Error('Opportunity not found.'));
    render(<OpportunitiesSection />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Opportunity not found.');
  });
});
