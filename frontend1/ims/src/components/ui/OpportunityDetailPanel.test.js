import { render, screen } from '@testing-library/react';
import OpportunityDetailPanel from './OpportunityDetailPanel';
import { API_ROOT } from '../../services/api';

test('renders approved placement terms and permitted attachment links', () => {
  render(<OpportunityDetailPanel detail={{
    title: 'Field placement', startDate: '2027-02-01', durationWeeks: 8,
    isPaid: false, responsibilities: 'Support the engineering team.',
    requiredAttachments: 'CV and transcript', attachments: [
      { id: 21, originalFileName: 'role.pdf' },
    ],
  }} />);

  expect(screen.getByText(/Starts 2027-02-01/)).toBeInTheDocument();
  expect(screen.getByText(/Unpaid/)).toBeInTheDocument();
  expect(screen.getByText('Support the engineering team.')).toBeInTheDocument();
  expect(screen.getByText(/CV and transcript/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'role.pdf' })).toHaveAttribute(
    'href', `${API_ROOT}/api/opportunities/21/download`,
  );
});
