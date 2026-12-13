import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CompanyOpportunityManager from './CompanyOpportunityManager';
import { fetchMyOpportunities, transitionOpportunity } from '../../services/api';

jest.mock('../../services/api', () => ({
  fetchMyOpportunities: jest.fn(),
  transitionOpportunity: jest.fn(),
}));
jest.mock('./OpportunityEvidence', () => () => null);
jest.mock('./OpportunityForm', () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  fetchMyOpportunities.mockResolvedValue([{ id: 9, title: 'Internship', status: 'PUBLISHED', slots: 2 }]);
  transitionOpportunity.mockResolvedValue({ id: 9, status: 'CLOSED' });
});

test('company reports external fill with a reason and sees the refreshed closed status', async () => {
  render(<CompanyOpportunityManager />);

  fireEvent.click(await screen.findByRole('button', { name: 'Report filled / close' }));
  fireEvent.change(screen.getByLabelText('Why is this advert closing?'), {
    target: { value: 'All places filled outside the platform.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm close' }));

  await waitFor(() => expect(transitionOpportunity).toHaveBeenCalledWith(
    9, 'CLOSED', 'All places filled outside the platform.',
  ));
  await waitFor(() => expect(fetchMyOpportunities).toHaveBeenCalledTimes(2));
});
