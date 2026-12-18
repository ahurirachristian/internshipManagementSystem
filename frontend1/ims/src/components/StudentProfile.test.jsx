import { render, screen } from '@testing-library/react';
import StudentProfile from './StudentProfile';
import { fetchMyProfile } from '../services/api';

jest.mock('./DashboardLayout', () => ({ children }) => <div>{children}</div>);
jest.mock('../services/api', () => ({
  fetchMyProfile: jest.fn(),
  saveMyProfile: jest.fn(),
  updateMyAccount: jest.fn(),
}));

beforeEach(() => {
  fetchMyProfile.mockResolvedValue({
    firstName: 'Ada',
    lastName: 'Lovelace',
    studentNumber: 'ST-001',
    registrationNumber: 'REG-001',
    degreeProgram: 'Computer Science',
    gender: 'Female',
    yearOfStudy: 3,
    email: 'ada@example.test',
    departmentName: 'Computing',
  });
});

afterEach(() => {
  jest.clearAllMocks();
});

test('Profile renders only profile-owned information', async () => {
  render(<StudentProfile />);

  expect(await screen.findByText('Personal Information')).toBeInTheDocument();
  expect(screen.getByText('Academic Information')).toBeInTheDocument();
  expect(screen.getByText('Supervisor Contacts')).toBeInTheDocument();
  expect(screen.queryByText('Download Report')).not.toBeInTheDocument();
  expect(screen.queryByText('Official Internship Record')).not.toBeInTheDocument();
  expect(screen.queryByText('Placement Record')).not.toBeInTheDocument();
  expect(screen.queryByText('Diary Log')).not.toBeInTheDocument();
  expect(screen.queryByText('Evaluations')).not.toBeInTheDocument();
});
