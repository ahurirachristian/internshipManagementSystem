import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import OpportunityDistribution from './OpportunityDistribution';
import {
  fetchOpportunityDistribution,
  fetchUniversities,
  offerToUniversities,
  transitionOpportunity,
} from '../../services/api';

jest.mock('../../services/api', () => ({
  fetchOpportunityDistribution: jest.fn(),
  fetchUniversities: jest.fn(),
  offerToUniversities: jest.fn(),
  transitionOpportunity: jest.fn(),
}));
jest.mock('./OpportunityHistory', () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  fetchOpportunityDistribution.mockResolvedValue([{
    opportunityId: 13,
    offerId: 4,
    title: 'Central placement',
    universityId: 7,
    universityName: 'University A',
    publicationStatus: 'PUBLISHED',
    studentFeedStatus: 'SHARED',
    opportunityStatus: 'PUBLISHED',
  }]);
  fetchUniversities.mockResolvedValue([
    { universityId: 7, fullName: 'University A' },
    { universityId: 8, fullName: 'University B' },
  ]);
  offerToUniversities.mockResolvedValue([{ id: 10 }]);
  transitionOpportunity.mockResolvedValue({ status: 'CLOSED' });
});

test('super admin can add an existing publication to a university that was missed', async () => {
  fetchOpportunityDistribution
    .mockResolvedValueOnce([{
      opportunityId: 13, offerId: 4, title: 'Central placement', universityId: 7,
      universityName: 'University A', publicationStatus: 'PUBLISHED',
      studentFeedStatus: 'SHARED', opportunityStatus: 'PUBLISHED',
    }])
    .mockResolvedValueOnce([
      { opportunityId: 13, offerId: 4, title: 'Central placement', universityId: 7,
        universityName: 'University A', publicationStatus: 'PUBLISHED',
        studentFeedStatus: 'SHARED', opportunityStatus: 'PUBLISHED' },
      { opportunityId: 13, offerId: 10, title: 'Central placement', universityId: 8,
        universityName: 'University B', publicationStatus: 'PUBLISHED',
        studentFeedStatus: 'SHARED', opportunityStatus: 'PUBLISHED' },
    ]);
  render(<OpportunityDistribution />);

  fireEvent.click(await screen.findByRole('button', { name: 'Publish to more universities' }));
  fireEvent.click(await screen.findByLabelText('University B'));
  fireEvent.click(screen.getByRole('button', { name: 'Publish now' }));

  await waitFor(() => expect(offerToUniversities).toHaveBeenCalledWith(13, [8], ''));
  await waitFor(() => expect(fetchOpportunityDistribution).toHaveBeenCalledTimes(2));
  expect(await screen.findByText('University B')).toBeInTheDocument();
  expect(screen.getAllByText('Publish to more universities')).toHaveLength(1);
});

test('super admin closes a central opportunity globally with a reason', async () => {
  render(<OpportunityDistribution />);

  fireEvent.click(await screen.findByRole('button', { name: 'Close for all universities' }));
  fireEvent.change(screen.getByLabelText('Global close reason'), { target: { value: 'All positions filled.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm global close' }));

  await waitFor(() => expect(transitionOpportunity).toHaveBeenCalledWith(13, 'CLOSED', 'All positions filled.'));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Close for all universities' })).not.toBeInTheDocument());
  expect(screen.getByText(/Opportunity #13 · closed/)).toBeInTheDocument();
});
