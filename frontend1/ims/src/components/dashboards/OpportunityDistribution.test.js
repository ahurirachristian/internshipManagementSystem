import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import OpportunityDistribution from './OpportunityDistribution';
import { fetchOpportunityDistribution, transitionOpportunity } from '../../services/api';

jest.mock('../../services/api', () => ({
  fetchOpportunityDistribution: jest.fn(),
  transitionOpportunity: jest.fn(),
}));
jest.mock('./OpportunityHistory', () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  fetchOpportunityDistribution.mockResolvedValue([{
    opportunityId: 13,
    offerId: 4,
    title: 'Central placement',
    universityName: 'University A',
    publicationStatus: 'PUBLISHED',
    studentFeedStatus: 'SHARED',
    opportunityStatus: 'PUBLISHED',
  }]);
  transitionOpportunity.mockResolvedValue({ status: 'CLOSED' });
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
