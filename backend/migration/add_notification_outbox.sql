-- Step 9: durable, per-recipient in-app notification delivery queue.
-- Apply during the Step 10 restored-copy rehearsal before deploying the code.

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'delivery_key') = 0,
    'ALTER TABLE notifications ADD COLUMN delivery_key VARCHAR(160) NULL', 'SELECT 1'));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @stmt = (SELECT IF(
    (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'uk_notifications_delivery_key') = 0,
    'CREATE UNIQUE INDEX uk_notifications_delivery_key ON notifications (delivery_key)', 'SELECT 1'));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS notification_outbox_deliveries (
    id BIGINT NOT NULL AUTO_INCREMENT,
    event_key VARCHAR(100) NOT NULL,
    recipient_user_id BIGINT NOT NULL,
    type VARCHAR(64) NOT NULL,
    title VARCHAR(200) NOT NULL,
    body VARCHAR(1000) NULL,
    link VARCHAR(500) NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    attempts INT NOT NULL DEFAULT 0,
    next_attempt_at DATETIME(6) NOT NULL,
    last_error VARCHAR(500) NULL,
    created_at DATETIME(6) NOT NULL,
    delivered_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    UNIQUE INDEX uk_notification_outbox_event_recipient (event_key, recipient_user_id),
    INDEX idx_notification_outbox_ready (status, next_attempt_at, id),
    INDEX idx_notification_outbox_event (event_key)
) ENGINE=InnoDB;
