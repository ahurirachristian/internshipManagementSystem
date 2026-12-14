-- Application review ownership and placement-to-advert traceability.
--
-- Company-backed applications retain company_id. Applications for adverts
-- without a company record use NULL and are reviewed by the applicant's own
-- university. Placements created from accepted applications retain vacancy_id;
-- company_id is nullable for external hosts. Existing rows are unchanged.
--
-- Apply after add_applications.sql and add_opportunity_propagation.sql:
--   mysql -u root -p internshipManagementSystem_db < backend/migration/link_applications_and_placements_to_adverts.sql
-- Safe to re-run.

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'applications'
       AND COLUMN_NAME = 'company_id'
       AND IS_NULLABLE = 'NO') > 0,
    'ALTER TABLE applications MODIFY company_id BIGINT NULL',
    'SELECT 1'
));
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'placements'
       AND COLUMN_NAME = 'company_id'
       AND IS_NULLABLE = 'NO') > 0,
    'ALTER TABLE placements MODIFY company_id BIGINT NULL',
    'SELECT 1'
));
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'placements'
       AND COLUMN_NAME = 'vacancy_id') = 0,
    'ALTER TABLE placements ADD COLUMN vacancy_id BIGINT NULL',
    'SELECT 1'
));
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'placements'
       AND INDEX_NAME = 'idx_placements_vacancy') = 0,
    'CREATE INDEX idx_placements_vacancy ON placements (vacancy_id)',
    'SELECT 1'
));
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;
