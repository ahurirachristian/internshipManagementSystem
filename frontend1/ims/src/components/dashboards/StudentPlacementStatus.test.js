import { studentPlacementStatusLabel } from './StudentDashboard';

test('accepted application and supervisor assignment are distinct student milestones', () => {
  expect(studentPlacementStatusLabel('OFFERED'))
    .toBe('Accepted · supervisor assignment pending');
  expect(studentPlacementStatusLabel('ASSIGNED')).toBe('Supervisor assigned');
});

test('later placement milestones and unknown values remain understandable', () => {
  expect(studentPlacementStatusLabel('ACTIVE')).toBe('Internship active');
  expect(studentPlacementStatusLabel('COMPLETED')).toBe('Internship completed');
  expect(studentPlacementStatusLabel('FUTURE_STATUS')).toBe('FUTURE_STATUS');
});
