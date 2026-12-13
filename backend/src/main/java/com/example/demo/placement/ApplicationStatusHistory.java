package com.example.demo.placement;

import java.time.LocalDateTime;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Immutable audit event for a persisted application lifecycle transition. */
@Entity
@Table(name = "application_status_history")
public class ApplicationStatusHistory {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "application_id", nullable = false)
    private Long applicationId;
    @Column(name = "from_status", length = 32)
    private String fromStatus;
    @Column(name = "to_status", nullable = false, length = 32)
    private String toStatus;
    @Column(name = "actor_user_id", nullable = false)
    private Long actorUserId;
    @Column(name = "actor_role", nullable = false, length = 32)
    private String actorRole;
    @Column(name = "reason", columnDefinition = "TEXT")
    private String reason;
    @Column(name = "changed_at", nullable = false)
    private LocalDateTime changedAt = LocalDateTime.now();

    public Long getId() { return id; }
    public Long getApplicationId() { return applicationId; }
    public void setApplicationId(Long value) { applicationId = value; }
    public String getFromStatus() { return fromStatus; }
    public void setFromStatus(String value) { fromStatus = value; }
    public String getToStatus() { return toStatus; }
    public void setToStatus(String value) { toStatus = value; }
    public Long getActorUserId() { return actorUserId; }
    public void setActorUserId(Long value) { actorUserId = value; }
    public String getActorRole() { return actorRole; }
    public void setActorRole(String value) { actorRole = value; }
    public String getReason() { return reason; }
    public void setReason(String value) { reason = value; }
    public LocalDateTime getChangedAt() { return changedAt; }
    public void setChangedAt(LocalDateTime value) { changedAt = value; }
}
