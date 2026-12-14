-- Step 7: persist the student statement, private submitted files, and every
-- lifecycle event. Existing applications are retained; no historical note,
-- document, or status event is fabricated.

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'applications' AND COLUMN_NAME = 'note') = 0,
    'ALTER TABLE applications ADD COLUMN note TEXT NULL', 'SELECT 1'));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'vacancies' AND COLUMN_NAME = 'application_required_documents') = 0,
    'ALTER TABLE vacancies ADD COLUMN application_required_documents TEXT NULL', 'SELECT 1'));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'applications' AND COLUMN_NAME = 'answers_json') = 0,
    'ALTER TABLE applications ADD COLUMN answers_json LONGTEXT NULL', 'SELECT 1'));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'vacancies' AND COLUMN_NAME = 'application_questions') = 0,
    'ALTER TABLE vacancies ADD COLUMN application_questions TEXT NULL', 'SELECT 1'));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS application_documents (
    id BIGINT NOT NULL AUTO_INCREMENT,
    application_id BIGINT NOT NULL,
    document_label VARCHAR(200) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    original_file_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    file_size BIGINT NOT NULL,
    uploaded_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    INDEX idx_application_documents_application (application_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS application_status_history (
    id BIGINT NOT NULL AUTO_INCREMENT,
    application_id BIGINT NOT NULL,
    from_status VARCHAR(32) NULL,
    to_status VARCHAR(32) NOT NULL,
    actor_user_id BIGINT NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    reason TEXT NULL,
    changed_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    INDEX idx_application_history_application_time (application_id, changed_at)
) ENGINE=InnoDB;
