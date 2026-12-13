-- Step 8: explain company/global closure and scheduled expiry in advert history.
-- Apply after add_opportunity_propagation.sql. Step 10 owns a restored-copy rehearsal.
SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'opportunity_status_history'
       AND COLUMN_NAME = 'reason') = 0,
    'ALTER TABLE opportunity_status_history ADD COLUMN reason VARCHAR(500) NULL',
    'SELECT 1'));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

-- Deadline expiry is performed by the scheduled system actor, so no user id is
-- fabricated for those immutable history entries.
SET @stmt = (SELECT IF(
    (SELECT IS_NULLABLE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'opportunity_status_history'
       AND COLUMN_NAME = 'changed_by') = 'NO',
    'ALTER TABLE opportunity_status_history MODIFY COLUMN changed_by BIGINT NULL',
    'SELECT 1'));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;
