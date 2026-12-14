-- Repair only the two Airtel fixture rows from the legacy VacancyDataSeeder.
-- The guards intentionally include the fixture's original title, company,
-- creation date, deadline and unmoderated state so real adverts are not rewritten.
-- Safe to rerun: after the first run the rows no longer match the PUBLISHED state.
START TRANSACTION;

INSERT INTO opportunity_status_history
    (vacancy_id, university_id, relay_type, from_status, to_status,
     changed_at, changed_by, reason)
SELECT v.id, NULL, NULL, v.status, 'PENDING_REVIEW', CURRENT_TIMESTAMP, NULL,
       'Requeued legacy Airtel demo fixture into moderation; legacy seeder bypassed review.'
FROM vacancies v
JOIN company c ON c.id = v.company_id
WHERE c.name = 'Airtel Uganda'
  AND v.company_id = 1
  AND v.title IN ('Software Development Intern', 'Network Operations Intern')
  AND v.created_at = '2026-08-01'
  AND v.deadline = '2026-09-30'
  AND v.origin = 'COMPANY'
  AND v.source_kind IS NULL
  AND v.source_reference IS NULL
  AND v.status = 'PUBLISHED'
  AND v.verification_status = 'UNVERIFIED';

INSERT INTO notifications
    (recipient_user_id, type, title, body, link, read_flag, created_at, delivery_key)
SELECT u.id, 'OPPORTUNITY_SUBMISSION', 'Airtel demo adverts need review',
       CONCAT(v.title, ' was requeued for moderation.'),
       '/admin/opportunities?view=review', 0, CURRENT_TIMESTAMP,
       CONCAT('airtel-legacy-requeue-', v.id, '-', u.id)
FROM vacancies v
JOIN company c ON c.id = v.company_id
JOIN users u ON u.super_admin = 1
WHERE c.name = 'Airtel Uganda'
  AND v.company_id = 1
  AND v.title IN ('Software Development Intern', 'Network Operations Intern')
  AND v.created_at = '2026-08-01'
  AND v.deadline = '2026-09-30'
  AND v.origin = 'COMPANY'
  AND v.source_kind IS NULL
  AND v.source_reference IS NULL
  AND v.status = 'PUBLISHED'
  AND v.verification_status = 'UNVERIFIED'
  AND NOT EXISTS (
      SELECT 1 FROM notifications n
      WHERE n.delivery_key = CONCAT('airtel-legacy-requeue-', v.id, '-', u.id)
  );

UPDATE vacancies v
JOIN company c ON c.id = v.company_id
SET v.status = 'PENDING_REVIEW',
    v.verification_status = 'UNVERIFIED',
    v.origin = 'COMPANY',
    v.source_kind = 'COMPANY_DIRECT',
    v.deadline = DATE_ADD(CURRENT_DATE, INTERVAL 30 DAY),
    v.published_at = NULL,
    v.reviewed_at = NULL,
    v.review_note = NULL,
    v.verified_by = NULL,
    v.verified_at = NULL,
    v.verification_note = NULL,
    v.updated_at = CURRENT_TIMESTAMP
WHERE c.name = 'Airtel Uganda'
  AND v.company_id = 1
  AND v.title IN ('Software Development Intern', 'Network Operations Intern')
  AND v.created_at = '2026-08-01'
  AND v.deadline = '2026-09-30'
  AND v.origin = 'COMPANY'
  AND v.source_kind IS NULL
  AND v.source_reference IS NULL
  AND v.status = 'PUBLISHED'
  AND v.verification_status = 'UNVERIFIED';

COMMIT;
