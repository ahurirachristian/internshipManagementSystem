import * as LucideIcons from 'lucide-react';
import { NAV_COLLECTIONS, NAV_LINKS, navGroupsForRole } from './nav';

test('student sidebar exposes the requested sections in order', () => {
  const links = navGroupsForRole('STUDENT').flatMap((group) => group.links);
  expect(links.map((link) => link.label)).toEqual([
    'Overview',
    'Profile',
    'Learning Institution',
    'Vacancies',
    'Companies',
    'Industrial Supervisor',
    'University Supervisor',
    'Opportunities',
    'Settings',
    'Diary',
    'Request a Role',
  ]);
});

test('student sidebar sections are grouped into semantic collections', () => {
  const groups = navGroupsForRole('STUDENT');
  expect(groups.map((group) => [group.label, group.links.map((link) => link.label)])).toEqual([
    ['Workspace', ['Overview']],
    [
      'Student Services',
      [
        'Profile',
        'Learning Institution',
        'Vacancies',
        'Companies',
        'Industrial Supervisor',
        'University Supervisor',
        'Opportunities',
        'Settings',
        'Diary',
      ],
    ],
    ['Administration', ['Request a Role']],
  ]);
});

test('every sidebar link uses a real lucide-react icon', () => {
  const lucideIcons = new Set(Object.values(LucideIcons));
  expect(NAV_LINKS.length).toBeGreaterThan(0);
  expect(NAV_LINKS.every((link) => lucideIcons.has(link.icon))).toBe(true);
});

test('every sidebar link has a unique id and a known collection', () => {
  const collectionIds = new Set(NAV_COLLECTIONS.map((collection) => collection.id));
  expect(new Set(NAV_LINKS.map((link) => link.id)).size).toBe(NAV_LINKS.length);
  expect(NAV_LINKS.every((link) => collectionIds.has(link.collection))).toBe(true);
});
