package com.example.demo.placement;

import java.time.LocalDate;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

/** Private student-to-university recommendation, independent of a published advert. */
@Entity
@Table(name = "opportunity_referrals", indexes = {
        @Index(name = "idx_opportunity_referrals_university_status", columnList = "university_id,status,submitted_at"),
        @Index(name = "idx_opportunity_referrals_student", columnList = "student_id,submitted_at")
})
public class OpportunityReferral {
    public enum Status { PENDING, APPROVED, REJECTED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "student_id", nullable = false)
    private Long studentId;
    @Column(name = "submitted_by", nullable = false)
    private Long submittedBy;
    @Column(name = "university_id", nullable = false)
    private Long universityId;
    @Column(nullable = false, length = 200)
    private String title;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;
    @Column(name = "external_org_name", nullable = false, length = 200)
    private String externalOrgName;
    @Column(length = 200)
    private String location;
    @Column(nullable = false)
    private LocalDate deadline;
    @Column(name = "source_reference", nullable = false, length = 500)
    private String sourceReference;
    @Column(length = 500)
    private String note;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.PENDING;
    @Column(name = "submitted_at", nullable = false)
    private LocalDateTime submittedAt = LocalDateTime.now();
    @Column(name = "reviewed_by")
    private Long reviewedBy;
    @Column(name = "reviewed_at")
    private LocalDateTime reviewedAt;
    @Column(name = "review_note", length = 500)
    private String reviewNote;
    @Column(name = "vacancy_id")
    private Long vacancyId;

    public Long getId() { return id; }
    public Long getStudentId() { return studentId; }
    public void setStudentId(Long value) { studentId = value; }
    public Long getSubmittedBy() { return submittedBy; }
    public void setSubmittedBy(Long value) { submittedBy = value; }
    public Long getUniversityId() { return universityId; }
    public void setUniversityId(Long value) { universityId = value; }
    public String getTitle() { return title; }
    public void setTitle(String value) { title = value; }
    public String getDescription() { return description; }
    public void setDescription(String value) { description = value; }
    public String getExternalOrgName() { return externalOrgName; }
    public void setExternalOrgName(String value) { externalOrgName = value; }
    public String getLocation() { return location; }
    public void setLocation(String value) { location = value; }
    public LocalDate getDeadline() { return deadline; }
    public void setDeadline(LocalDate value) { deadline = value; }
    public String getSourceReference() { return sourceReference; }
    public void setSourceReference(String value) { sourceReference = value; }
    public String getNote() { return note; }
    public void setNote(String value) { note = value; }
    public Status getStatus() { return status; }
    public void setStatus(Status value) { status = value; }
    public LocalDateTime getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(LocalDateTime value) { submittedAt = value; }
    public Long getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(Long value) { reviewedBy = value; }
    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(LocalDateTime value) { reviewedAt = value; }
    public String getReviewNote() { return reviewNote; }
    public void setReviewNote(String value) { reviewNote = value; }
    public Long getVacancyId() { return vacancyId; }
    public void setVacancyId(Long value) { vacancyId = value; }
}
