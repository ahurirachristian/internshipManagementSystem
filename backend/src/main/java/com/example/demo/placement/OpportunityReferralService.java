package com.example.demo.placement;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.demo.audit.AuditLogService;
import com.example.demo.auth.Role;
import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;
import com.example.demo.notification.NotificationService;
import com.example.demo.student.Student;
import com.example.demo.student.StudentRepository;

@Service
@Transactional
public class OpportunityReferralService {
    private final OpportunityReferralRepository referrals;
    private final StudentRepository students;
    private final UserRepository users;
    private final VacancyRepository vacancies;
    private final OpportunityService opportunityService;
    private final NotificationService notifications;
    private final AuditLogService audit;

    public OpportunityReferralService(OpportunityReferralRepository referrals, StudentRepository students,
            UserRepository users, VacancyRepository vacancies, OpportunityService opportunityService,
            NotificationService notifications, AuditLogService audit) {
        this.referrals = referrals;
        this.students = students;
        this.users = users;
        this.vacancies = vacancies;
        this.opportunityService = opportunityService;
        this.notifications = notifications;
        this.audit = audit;
    }

    public OpportunityReferral submit(UserEntity actor, OpportunityReferralCreateRequest request) {
        requireRole(actor, Role.STUDENT);
        Student student = students.findByUserId(actor.getId())
                .orElseThrow(() -> new AccessDeniedException("A student profile is required to refer an opportunity."));
        if (student.getUniversityId() == null) {
            throw new AccessDeniedException("Your student profile must be linked to a university.");
        }
        if (request.deadline().isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("The opportunity deadline must be today or later.");
        }
        OpportunityReferral row = new OpportunityReferral();
        row.setStudentId(student.getId());
        row.setSubmittedBy(actor.getId());
        row.setUniversityId(student.getUniversityId());
        row.setTitle(request.title().trim());
        row.setDescription(request.description().trim());
        row.setExternalOrgName(request.externalOrgName().trim());
        row.setLocation(clean(request.location()));
        row.setDeadline(request.deadline());
        row.setSourceReference(request.sourceReference().trim());
        row.setNote(clean(request.note()));
        OpportunityReferral saved = referrals.save(row);

        List<Long> reviewers = users.findByUniversityIdAndRole(student.getUniversityId(), Role.SUPERVISOR)
                .stream().map(UserEntity::getId).toList();
        notifications.notify(reviewers, "OPPORTUNITY_REFERRAL", "Student referred an opportunity",
                "\"" + saved.getTitle() + "\" is waiting for university review.", "/university/opportunities");
        audit.log(actor.getUsername(), actor.getRole().name(), "OPPORTUNITY_REFERRAL_SUBMITTED",
                "OpportunityReferral", "Referral " + saved.getId() + " submitted to university "
                        + student.getUniversityId(), null);
        return saved;
    }

    @Transactional(readOnly = true)
    public List<OpportunityReferral> mine(UserEntity actor) {
        requireRole(actor, Role.STUDENT);
        Student student = students.findByUserId(actor.getId())
                .orElseThrow(() -> new AccessDeniedException("A student profile is required."));
        return referrals.findByStudentIdOrderBySubmittedAtDesc(student.getId());
    }

    @Transactional(readOnly = true)
    public List<OpportunityReferral> queue(UserEntity actor) {
        requireReviewer(actor);
        return referrals.findByUniversityIdAndStatusOrderBySubmittedAtAsc(
                actor.getUniversityId(), OpportunityReferral.Status.PENDING);
    }

    public OpportunityReferral review(UserEntity actor, Long id, OpportunityReferralReviewRequest request) {
        requireReviewer(actor);
        OpportunityReferral row = referrals.findByIdForUpdate(id)
                .filter(candidate -> Objects.equals(candidate.getUniversityId(), actor.getUniversityId()))
                .orElseThrow(() -> new NoSuchElementException("Opportunity referral not found."));
        if (row.getStatus() != OpportunityReferral.Status.PENDING) {
            throw new IllegalStateException("This referral has already been reviewed.");
        }
        OpportunityReferral.Status decision = OpportunityReferral.Status.valueOf(request.decision());
        if (decision == OpportunityReferral.Status.REJECTED
                && (request.note() == null || request.note().isBlank())) {
            throw new IllegalArgumentException("A reason is required when declining a referral.");
        }
        row.setStatus(decision);
        row.setReviewedBy(actor.getId());
        row.setReviewedAt(LocalDateTime.now());
        row.setReviewNote(clean(request.note()));

        if (decision == OpportunityReferral.Status.APPROVED) {
            Vacancy advert = new Vacancy(row.getTitle(), row.getDescription(), null, row.getLocation(), null,
                    Vacancy.Status.PUBLISHED.name(), row.getDeadline(), LocalDate.now());
            advert.setOrigin(Vacancy.Origin.UNIVERSITY);
            advert.setSourceKind(Vacancy.SourceKind.REFERRAL);
            advert.setSourceReference(row.getSourceReference());
            advert.setExternalOrgName(row.getExternalOrgName());
            advert.setVerificationStatus(Vacancy.VerificationStatus.VERIFIED);
            advert.setVerifiedBy(actor.getId());
            advert.setVerifiedAt(LocalDateTime.now());
            advert.setPublishedAt(LocalDateTime.now());
            advert.setUpdatedAt(LocalDateTime.now());
            Vacancy savedAdvert = vacancies.save(advert);
            row.setVacancyId(savedAdvert.getId());
            opportunityService.publishLocalUniversityShare(actor, savedAdvert);
        }

        OpportunityReferral saved = referrals.save(row);
        notifications.notify(List.of(row.getSubmittedBy()), "OPPORTUNITY_REFERRAL_REVIEWED",
                decision == OpportunityReferral.Status.APPROVED ? "Opportunity referral approved" : "Opportunity referral declined",
                decision == OpportunityReferral.Status.APPROVED
                        ? "Your referral \"" + row.getTitle() + "\" was approved and shared with eligible students."
                        : "Your referral \"" + row.getTitle() + "\" was not approved."
                                + (row.getReviewNote() == null ? "" : " Reason: " + row.getReviewNote()),
                "/student/dashboard");
        audit.log(actor.getUsername(), actor.getRole().name(), "OPPORTUNITY_REFERRAL_" + decision.name(),
                "OpportunityReferral", "Referral " + row.getId() + " reviewed by university "
                        + actor.getUniversityId(), null);
        return saved;
    }

    private void requireReviewer(UserEntity actor) {
        if (actor.getRole() != Role.SUPERVISOR || actor.getUniversityId() == null) {
            throw new AccessDeniedException("A university-linked supervisor account is required.");
        }
    }

    private void requireRole(UserEntity actor, Role role) {
        if (actor.getRole() != role) throw new AccessDeniedException("This action is not permitted for your account.");
    }

    private String clean(String value) { return value == null || value.isBlank() ? null : value.trim(); }
}
