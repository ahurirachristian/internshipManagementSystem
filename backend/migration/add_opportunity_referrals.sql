-- Phase 5: student recommendations remain private until their university approves.
-- Run after add_opportunity_propagation.sql. This additive table intentionally
-- does not create a vacancy until approval, so pending/rejected referrals cannot
-- accidentally enter any vacancy feed or application path.
CREATE TABLE IF NOT EXISTS opportunity_referrals (
    id BIGINT NOT NULL AUTO_INCREMENT,
    student_id BIGINT NOT NULL,
    submitted_by BIGINT NOT NULL,
    university_id BIGINT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    external_org_name VARCHAR(200) NOT NULL,
    location VARCHAR(200) NULL,
    deadline DATE NOT NULL,
    source_reference VARCHAR(500) NOT NULL,
    note VARCHAR(500) NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    submitted_at DATETIME(6) NOT NULL,
    reviewed_by BIGINT NULL,
    reviewed_at DATETIME(6) NULL,
    review_note VARCHAR(500) NULL,
    vacancy_id BIGINT NULL,
    PRIMARY KEY (id),
    KEY idx_opportunity_referrals_university_status (university_id, status, submitted_at),
    KEY idx_opportunity_referrals_student (student_id, submitted_at)
) ENGINE=InnoDB;
