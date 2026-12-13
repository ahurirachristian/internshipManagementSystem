-- Step 8: explain company/global closure and scheduled expiry in advert history.
-- Apply after add_opportunity_propagation.sql. Step 10 owns a restored-copy rehearsal.
ALTER TABLE opportunity_status_history
    ADD COLUMN reason VARCHAR(500) NULL;

-- Deadline expiry is performed by the scheduled system actor, so no user id is
-- fabricated for those immutable history entries.
ALTER TABLE opportunity_status_history
    MODIFY COLUMN changed_by BIGINT NULL;
