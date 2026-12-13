package com.example.demo.notification;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/** Durable per-recipient delivery record for in-app notification fanout. */
@Entity
@Table(name = "notification_outbox_deliveries", indexes = {
        @Index(name = "idx_notification_outbox_ready", columnList = "status, next_attempt_at, id"),
        @Index(name = "idx_notification_outbox_event", columnList = "event_key")
}, uniqueConstraints = @UniqueConstraint(name = "uk_notification_outbox_event_recipient",
        columnNames = { "event_key", "recipient_user_id" }))
public class NotificationOutboxDelivery {
    public enum Status { PENDING, RETRY, DELIVERED, FAILED }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "event_key", nullable = false, length = 100)
    private String eventKey;
    @Column(name = "recipient_user_id", nullable = false)
    private Long recipientUserId;
    @Column(nullable = false, length = 64)
    private String type;
    @Column(nullable = false, length = 200)
    private String title;
    @Column(length = 1000)
    private String body;
    @Column(length = 500)
    private String link;
    @Column(nullable = false, length = 16)
    private String status = Status.PENDING.name();
    @Column(nullable = false)
    private int attempts;
    @Column(name = "next_attempt_at", nullable = false)
    private LocalDateTime nextAttemptAt = LocalDateTime.now();
    @Column(name = "last_error", length = 500)
    private String lastError;
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
    @Column(name = "delivered_at")
    private LocalDateTime deliveredAt;

    public Long getId() { return id; }
    public String getEventKey() { return eventKey; }
    public void setEventKey(String value) { eventKey = value; }
    public Long getRecipientUserId() { return recipientUserId; }
    public void setRecipientUserId(Long value) { recipientUserId = value; }
    public String getType() { return type; }
    public void setType(String value) { type = value; }
    public String getTitle() { return title; }
    public void setTitle(String value) { title = value; }
    public String getBody() { return body; }
    public void setBody(String value) { body = value; }
    public String getLink() { return link; }
    public void setLink(String value) { link = value; }
    public Status getStatus() { return Status.valueOf(status); }
    public void setStatus(Status value) { status = value.name(); }
    public int getAttempts() { return attempts; }
    public void setAttempts(int value) { attempts = value; }
    public LocalDateTime getNextAttemptAt() { return nextAttemptAt; }
    public void setNextAttemptAt(LocalDateTime value) { nextAttemptAt = value; }
    public String getLastError() { return lastError; }
    public void setLastError(String value) { lastError = value; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getDeliveredAt() { return deliveredAt; }
    public void setDeliveredAt(LocalDateTime value) { deliveredAt = value; }
}
