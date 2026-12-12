import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import OpportunityHistory from './OpportunityHistory';
import { fetchOpportunityHistory } from '../../services/api';

jest.mock('../../services/api', () => ({
  fetchOpportunityHistory: jest.fn(),
}));

describe('OpportunityHistory', () => {
  beforeEach(() => jest.clearAllMocks());

  test('loads and renders the advert and relay history when expanded', async () => {
    fetchOpportunityHistory.mockResolvedValue([
      { id: 1, fromStatus: 'PENDING_REVIEW', toStatus: 'PUBLISHED', changedAt: '2026-12-01T09:00:00' },
      { id: 2, relayType: 'OFFER', fromStatus: 'OFFERED', toStatus: 'ACCEPTED', changedAt: '2026-12-02T10:00:00' },
    ]);
    render(<OpportunityHistory opportunityId={42} />);

    fireEvent.click(screen.getByRole('button', { name: 'View history' }));

    expect(await screen.findByText('pending review → published')).toBeInTheDocument();
    expect(screen.getByText('offered → accepted')).toBeInTheDocument();
    expect(screen.getByText(/offer relay/)).toBeInTheDocument();
    expect(fetchOpportunityHistory).toHaveBeenCalledWith(42);
  });

  test('shows a scoped server error without losing the history control', async () => {
    fetchOpportunityHistory.mockRejectedValue(new Error('Opportunity not found.'));
    render(<OpportunityHistory opportunityId={9} />);
    fireEvent.click(screen.getByRole('button', { name: 'View history' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Opportunity not found.');
    await waitFor(() => expect(fetchOpportunityHistory).toHaveBeenCalledWith(9));
    expect(screen.getByRole('button', { name: 'Hide history' })).toBeInTheDocument();
  });

  test('shows an empty state when the viewer has no visible history rows', async () => {
    fetchOpportunityHistory.mockResolvedValue([]);
    render(<OpportunityHistory opportunityId={10} />);
    fireEvent.click(screen.getByRole('button', { name: 'View history' }));

    expect(await screen.findByText('No history has been recorded yet.')).toBeInTheDocument();
  });
});
