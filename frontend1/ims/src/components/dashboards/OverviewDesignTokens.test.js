import fs from 'fs';
import path from 'path';

const files = [
  path.resolve(__dirname, '../../pages/student/StudentOverviewPage.jsx'),
  path.resolve(__dirname, '../InternshipProgress.jsx'),
  path.resolve(__dirname, 'OverviewSection.js'),
  path.resolve(__dirname, '../../charts/ProgressCharts.jsx'),
  path.resolve(__dirname, 'EvaluationScoresChart.jsx'),
  path.resolve(__dirname, 'DiaryCadenceChart.jsx'),
];

const adHocPalette = /\b(?:teal|indigo|purple|emerald|amber|rose|sky)-/;

test('Overview visuals use semantic tokens instead of ad hoc palette classes', () => {
  const offenders = files.filter((file) => adHocPalette.test(fs.readFileSync(file, 'utf8')));
  expect(offenders).toEqual([]);
});
