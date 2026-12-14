package com.example.demo.placement;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.Map;
import java.util.function.Function;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.demo.audit.AuditLogService;
import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;
import com.example.demo.department.Department;
import com.example.demo.department.DepartmentRepository;
import com.example.demo.notification.NotificationService;
import com.example.demo.programme.Programme;
import com.example.demo.programme.ProgrammeRepository;
import com.example.demo.school.School;
import com.example.demo.school.SchoolRepository;
import com.example.demo.student.Student;
import com.example.demo.student.StudentRepository;
import com.example.demo.university.UniversityRepository;

/**
 * S3.1 (opportunity plan §6.1): {@code POST /api/opportunities} — one endpoint
 * where the session role decides everything that carries authority:
 *
 * <ul>
 *   <li><b>Origin and initial status are derived, never read from the body</b>
 *       [H5]. A company posts {@code COMPANY} + {@code PENDING_REVIEW} +
 *       {@code UNVERIFIED} (R1's private state); a super admin sourcing an offer
 *       posts {@code SUPER_ADMIN} + {@code PUBLISHED} + {@code VERIFIED} in one
 *       move (R2 — the legitimacy verdict is their session, recorded with
 *       {@code verified_by}/{@code verified_at} and their required
 *       {@code sourceReference} evidence); a plain {@code ADMIN} without the
 *       {@code super_admin} flag is treated as a submitter, not a moderator, and
 *       lands in {@code PENDING_REVIEW}.</li>
 *   <li><b>The supervisor's two paths</b> (both stories are the same role):
 *       {@code sourceKind=UNIVERSITY_SOURCED} is R5 — the university is the
 *       trusted verifier (D2), so it is born {@code PUBLISHED} for its own
 *       university; anything else is R6 — a proposal the university reviews,
 *       born {@code PENDING_REVIEW}, and its {@code opportunity_submissions} row
 *       is written in the same save — the session's university, never the body's
 *       [H7] — so the university's queue holds it from the first second.</li>
 *   <li><b>{@code companyId} comes from the session, never the body</b> [H8],
 *       and every non-company origin has no company at all — the external
 *       organisation's name is then required (R2/R5/R6 may have no company
 *       record).</li>
 *   <li><b>Targeting ids must belong to the actor's university</b> [H7]: a
 *       supervisor cannot aim an advert at another university's schools, and an
 *       actor with no university cannot claim academic targeting at all. The
 *       {@code Integer}/{@code Long} conversion happens once, here — never in a
 *       controller (§2.5).</li>
 * </ul>
 *
 * <p>Side effects follow the house rule: one audit row always, and the §9
 * catalog's audience depends on who is actually waiting — a company or
 * plain-admin submission goes to the super admins' inbox
 * ({@code OPPORTUNITY_SUBMITTED}), while an R6 proposal goes to the proposing
 * university's own supervisors ({@code OPPORTUNITY_SUBMISSION}) because D2 says
 * it never passes the super admin at all. A born-published advert awaits nobody's
 * decision, so it is audited and never announced as awaiting review.
 */
@Service
@Transactional
public class OpportunityService {

    private final VacancyRepository vacancyRepository;
    private final OpportunitySubmissionRepository submissionRepository;
    private final OpportunityOfferRepository offerRepository;
    private final OpportunityShareRepository shareRepository;
    private final OpportunityStatusHistoryRepository historyRepository;
    private final ApplicationRepository applicationRepository;
    private final StudentRepository studentRepository;
    private final OpportunityAudienceResolver audienceResolver;
    private final OpportunityEligibilityService eligibilityService;
    private final OpportunityAttachmentService attachmentService;
    private final SchoolRepository schoolRepository;
    private final DepartmentRepository departmentRepository;
    private final ProgrammeRepository programmeRepository;
    private final UniversityRepository universityRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public OpportunityService(VacancyRepository vacancyRepository,
            OpportunitySubmissionRepository submissionRepository,
            OpportunityOfferRepository offerRepository,
            OpportunityShareRepository shareRepository,
            OpportunityStatusHistoryRepository historyRepository,
            ApplicationRepository applicationRepository, StudentRepository studentRepository,
            OpportunityAudienceResolver audienceResolver,
            OpportunityEligibilityService eligibilityService,
            OpportunityAttachmentService attachmentService,
            SchoolRepository schoolRepository,
            DepartmentRepository departmentRepository, ProgrammeRepository programmeRepository,
            UniversityRepository universityRepository,
            UserRepository userRepository, NotificationService notificationService,
            AuditLogService auditLogService) {
        this.vacancyRepository = vacancyRepository;
        this.submissionRepository = submissionRepository;
        this.offerRepository = offerRepository;
        this.shareRepository = shareRepository;
        this.historyRepository = historyRepository;
        this.applicationRepository = applicationRepository;
        this.studentRepository = studentRepository;
        this.audienceResolver = audienceResolver;
        this.eligibilityService = eligibilityService;
        this.attachmentService = attachmentService;
        this.schoolRepository = schoolRepository;
        this.departmentRepository = departmentRepository;
        this.programmeRepository = programmeRepository;
        this.universityRepository = universityRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
    }

    /**
     * What the session says this submission is — the only source of the four
     * fields a client may try to forge.
     */
    private record Derived(Vacancy.Origin origin, Vacancy.Status status,
            Vacancy.VerificationStatus verification, Long companyId, boolean awaitingReview) {
    }

    public Vacancy create(UserEntity actor, OpportunityCreateRequest request) {
        Derived derived = derive(actor, request);
        Vacancy.SourceKind sourceKind = resolveSourceKind(actor, request);
        if (requiresSourceReference(actor, sourceKind)) {
            requireSourceEvidence(request);
        }
        if (derived.companyId() == null
                && (request.externalOrgName() == null || request.externalOrgName().isBlank())) {
            // R2/R5/R6 may have no company record — the advert still has to say who is
            // offering the internship, or a student cannot decide or show up.
            throw new IllegalArgumentException(
                    "An opportunity with no company must name the external organisation.");
        }
        validateLogistics(request);
        validateTargeting(actor, request);

        Vacancy advert = new Vacancy(request.title(), request.description(), derived.companyId(),
                request.location(), request.requirements(), derived.status().name(),
                request.deadline(), LocalDate.now());
        advert.setOrigin(derived.origin());
        advert.setExternalOrgName(request.externalOrgName());
        advert.setSourceKind(sourceKind);
        advert.setSourceReference(request.sourceReference());
        advert.setVerificationStatus(derived.verification());
        if (derived.verification() == Vacancy.VerificationStatus.VERIFIED) {
            advert.setVerifiedBy(actor.getId());
            advert.setVerifiedAt(LocalDateTime.now());
        }
        if (derived.status() == Vacancy.Status.PUBLISHED) {
            advert.setPublishedAt(LocalDateTime.now());
        }
        advert.setUpdatedAt(LocalDateTime.now());
        copyAwareness(request, advert);
        copyLogistics(request, advert);
        copyTargetingAndContact(request, advert);

        Vacancy saved = vacancyRepository.save(advert);

        // R5 is published by the university itself. Publication and its local
        // student share are one transaction, so no published advert can be left
        // absent from the university feed by a second manual step.
        if (derived.origin() == Vacancy.Origin.UNIVERSITY) {
            publishLocalUniversityShare(actor, saved);
        }

        OpportunitySubmission proposal = null;
        if (derived.origin() == Vacancy.Origin.SUPERVISOR) {
            // R6: the proposal is a submission for approval — one hop of review at
            // the university that was forced from the session, never the body [H7].
            proposal = new OpportunitySubmission();
            proposal.setVacancyId(saved.getId());
            proposal.setUniversityId(actor.getUniversityId());
            proposal.setSubmittedBy(actor.getId());
            submissionRepository.save(proposal);
        }

        auditLogService.log(actor.getUsername(), actor.getRole().name(), "OPPORTUNITY_SUBMITTED", "Vacancy",
                "Opportunity " + saved.getId() + " created with origin " + saved.getOrigin()
                        + ", status " + saved.getStatus()
                        + (proposal != null ? ", submission " + proposal.getId() : ""), null);
        if (derived.awaitingReview()) {
            if (derived.origin() == Vacancy.Origin.SUPERVISOR) {
                // §9: an R6 submission goes to its own university's supervisors.
                notificationService.notify(supervisorIds(actor.getUniversityId()), "OPPORTUNITY_SUBMISSION",
                        "A supervisor submitted an opportunity",
                        "\"" + saved.getTitle() + "\" is waiting for the university's review.",
                        "/university/opportunities");
            } else {
                notificationService.notify(superAdminIds(), "OPPORTUNITY_SUBMITTED",
                        "New opportunity awaiting review",
                        "\"" + saved.getTitle() + "\" was submitted for review.", "/admin/opportunities");
            }
        }
        return saved;
    }

    /**
     * Update an advert's student-facing content. Material changes to a live
     * advert return it to moderation so the student feed stops showing the old
     * approval alongside changed terms. Identity, origin, company, lifecycle
     * status and verification fields always remain server controlled.
     */
    public Vacancy update(UserEntity actor, Long vacancyId, OpportunityCreateRequest request) {
        Vacancy advert = vacancyRepository.findById(vacancyId)
                .orElseThrow(() -> new java.util.NoSuchElementException("Opportunity not found."));
        requireCanEdit(actor, advert);
        validateLogistics(request);
        Vacancy.SourceKind effectiveSourceKind = request.sourceKind() == null || request.sourceKind().isBlank()
                ? advert.getSourceKind() : parseSourceKind(request.sourceKind());
        if (requiresSourceReference(actor, effectiveSourceKind)) {
            requireSourceEvidence(request);
        }
        if ("SUPERVISOR".equals(actor.getRole().name())) {
            validateTargeting(actor, request);
        }
        if (advert.getCompanyId() == null
                && (request.externalOrgName() == null || request.externalOrgName().isBlank())) {
            throw new IllegalArgumentException("An opportunity with no company must name the external organisation.");
        }

        boolean reverify = advert.getStatus() == Vacancy.Status.PUBLISHED
                && materiallyChanged(advert, request);
        copyEditableContent(advert, request);
        advert.setUpdatedAt(LocalDateTime.now());
        if (reverify) {
            advert.setStatus(Vacancy.Status.PENDING_REVIEW);
            advert.setVerificationStatus(Vacancy.VerificationStatus.UNVERIFIED);
            advert.setVerifiedAt(null);
            advert.setVerificationNote(null);
            advert.setReviewedAt(null);
            advert.setReviewNote(null);
        }
        Vacancy saved = vacancyRepository.save(advert);

        if (reverify) {
            recordAdvertEditForReverification(actor, saved);
            notificationService.notify(superAdminIds(), "OPPORTUNITY_SUBMITTED",
                    "Updated opportunity awaiting review",
                    "\"" + saved.getTitle() + "\" changed after publication and is hidden until re-verified.",
                    "/admin/opportunities");
        }
        auditLogService.log(actor.getUsername(), actor.getRole().name(), "OPPORTUNITY_UPDATED", "Vacancy",
                "Opportunity " + saved.getId() + (reverify
                        ? " materially edited and returned to verification"
                        : " content updated"), null);
        return saved;
    }

    private void requireCanEdit(UserEntity actor, Vacancy advert) {
        if (Boolean.TRUE.equals(actor.getSuperAdmin())) {
            return;
        }
        if ("COMPANY".equals(actor.getRole().name())
                && advert.getOrigin() == Vacancy.Origin.COMPANY
                && Objects.equals(actor.getCompanyId(), advert.getCompanyId())) {
            return;
        }
        if ("SUPERVISOR".equals(actor.getRole().name())
                && actor.getUniversityId() != null) {
            boolean universitySource = advert.getOrigin() == Vacancy.Origin.UNIVERSITY
                    && shareRepository.findByVacancyIdAndUniversityId(advert.getId(), actor.getUniversityId())
                            .isPresent();
            boolean ownProposal = advert.getOrigin() == Vacancy.Origin.SUPERVISOR
                    && submissionRepository.findByVacancyId(advert.getId())
                            .filter(row -> Objects.equals(row.getSubmittedBy(), actor.getId())
                                    && Objects.equals(row.getUniversityId(), actor.getUniversityId()))
                            .isPresent();
            if (universitySource || ownProposal) {
                return;
            }
        }
        throw new java.util.NoSuchElementException("Opportunity not found.");
    }

    private boolean materiallyChanged(Vacancy advert, OpportunityCreateRequest request) {
        return !Objects.equals(advert.getTitle(), request.title())
                || !Objects.equals(advert.getDescription(), request.description())
                || !Objects.equals(advert.getLocation(), request.location())
                || !Objects.equals(advert.getRequirements(), request.requirements())
                || !Objects.equals(advert.getDeadline(), request.deadline())
                || !Objects.equals(advert.getExternalOrgName(), request.externalOrgName())
                || !Objects.equals(advert.getSourceKind(), parseSourceKind(request.sourceKind(), advert.getSourceKind()))
                || !Objects.equals(advert.getSourceReference(), request.sourceReference())
                || !Objects.equals(advert.getResponsibilities(), request.responsibilities())
                || !Objects.equals(advert.getDeliverablesExpected(), request.deliverablesExpected())
                || !Objects.equals(advert.getBenefits(), request.benefits())
                || !Objects.equals(advert.getRequiredSkills(), request.requiredSkills())
                || !Objects.equals(advert.getNiceToHave(), request.niceToHave())
                || !Objects.equals(advert.getToolsTechnologies(), request.toolsTechnologies())
                || !Objects.equals(advert.getSafetyOrientationRequired(),
                        Boolean.TRUE.equals(request.safetyOrientationRequired()))
                || !Objects.equals(advert.getSafetyNotes(), request.safetyNotes())
                || !Objects.equals(advert.getWorkMode(), parseWorkMode(request.workMode(), advert.getWorkMode()))
                || !Objects.equals(advert.getCountry(), request.country())
                || !Objects.equals(advert.getCity(), request.city())
                || !Objects.equals(advert.getAddressDetail(), request.addressDetail())
                || !Objects.equals(advert.getDurationWeeks(), request.durationWeeks())
                || !Objects.equals(advert.getStartDate(), request.startDate())
                || !Objects.equals(advert.getEndDate(), request.endDate())
                || !Objects.equals(advert.getIsPaid(), request.isPaid())
                || !sameDecimal(advert.getStipendAmount(), request.stipendAmount())
                || !Objects.equals(advert.getStipendCurrency(), request.stipendCurrency())
                || !Objects.equals(advert.getStipendPeriod(), request.stipendPeriod())
                || !Objects.equals(advert.getTargetSchoolIds(), request.targetSchoolIds())
                || !Objects.equals(advert.getTargetDepartmentIds(), request.targetDepartmentIds())
                || !Objects.equals(advert.getTargetProgrammeIds(), request.targetProgrammeIds())
                || !Objects.equals(advert.getTargetYearOfStudy(), request.targetYearOfStudy())
                || !Objects.equals(advert.getTargetDegreeLevels(), request.targetDegreeLevels())
                || !sameDecimal(advert.getMinCgpa(), request.minCgpa())
                || !Objects.equals(advert.getSlots(), request.slots())
                || !Objects.equals(advert.getEligibilityNotes(), request.eligibilityNotes())
                || !Objects.equals(advert.getContactPersonName(), request.contactPersonName())
                || !Objects.equals(advert.getContactRole(), request.contactRole())
                || !Objects.equals(advert.getContactEmail(), request.contactEmail())
                || !Objects.equals(advert.getContactPhone(), request.contactPhone())
                || !Objects.equals(advert.getApplicationInstructions(), request.applicationInstructions())
                || !Objects.equals(advert.getApplicationEmail(), request.applicationEmail())
                || !Objects.equals(advert.getApplicationPhone(), request.applicationPhone())
                || !Objects.equals(advert.getApplicationUrl(), request.applicationUrl())
                || !Objects.equals(advert.getRequiredAttachments(), request.requiredAttachments())
                || !Objects.equals(advert.getApplicationQuestions(), request.applicationQuestions())
                || !Objects.equals(advert.getApplicationRequiredDocuments(), request.applicationRequiredDocuments());
    }

    private boolean sameDecimal(java.math.BigDecimal left, java.math.BigDecimal right) {
        return left == null ? right == null : right != null && left.compareTo(right) == 0;
    }

    private Vacancy.WorkMode parseWorkMode(String value, Vacancy.WorkMode current) {
        if (value == null || value.isBlank()) {
            return current;
        }
        try {
            return Vacancy.WorkMode.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Unknown work mode: " + value);
        }
    }

    private void copyEditableContent(Vacancy advert, OpportunityCreateRequest request) {
        advert.setTitle(request.title());
        advert.setDescription(request.description());
        advert.setLocation(request.location());
        advert.setRequirements(request.requirements());
        advert.setDeadline(request.deadline());
        advert.setExternalOrgName(request.externalOrgName());
        if (request.sourceKind() != null && !request.sourceKind().isBlank()) {
            advert.setSourceKind(parseSourceKind(request.sourceKind(), advert.getSourceKind()));
        }
        advert.setSourceReference(request.sourceReference());
        copyAwareness(request, advert);
        copyLogistics(request, advert);
        copyTargetingAndContact(request, advert);
    }

    private Vacancy.SourceKind parseSourceKind(String value, Vacancy.SourceKind current) {
        if (value == null || value.isBlank()) {
            return current;
        }
        try {
            return Vacancy.SourceKind.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Unknown source kind: " + value);
        }
    }

    private void recordAdvertEditForReverification(UserEntity actor, Vacancy advert) {
        OpportunityStatusHistory row = new OpportunityStatusHistory();
        row.setVacancyId(advert.getId());
        row.setFromStatus(Vacancy.Status.PUBLISHED.name());
        row.setToStatus(Vacancy.Status.PENDING_REVIEW.name());
        row.setChangedBy(actor.getId());
        historyRepository.save(row);
    }

    /**
     * S3.3: {@code GET /mine} — what the caller put into the system themselves.
     *
     * <p>A company sees exactly its own {@code origin=COMPANY} submissions, never a
     * rival's [H1]; a supervisor sees the proposals they personally submitted,
     * through their {@code opportunity_submissions} rows — rejected ones included,
     * because knowing your proposal was turned down is part of the story. Rows are
     * resolved through the vacancy table and dropped when the advert is gone, so
     * the list can never 500 on a dangling link.
     *
     * <p>Not here: R5's university-sourced adverts. They carry no creator column
     * (D1 kept {@code vacancies} free of them) and no relay row until S6.3 shares
     * them — at which point this university's share makes them visible through the
     * {@code /shared} view instead. The creator sees their sourced advert the
     * moment it reaches an audience, which is also the first moment there is
     * anything to act on.
     */
    public java.util.List<Vacancy> listMine(UserEntity actor) {
        return switch (actor.getRole().name()) {
            case "COMPANY" -> {
                if (actor.getCompanyId() == null) {
                    throw new AccessDeniedException("Your account is not linked to a company.");
                }
                yield vacancyRepository.findByCompanyId(actor.getCompanyId()).stream()
                        .filter(v -> v.getOrigin() == Vacancy.Origin.COMPANY)
                        .toList();
            }
            case "SUPERVISOR" -> submissionRepository
                    .findBySubmittedByOrderBySubmittedAtDesc(actor.getId()).stream()
                    .map(row -> vacancyRepository.findById(row.getVacancyId()).orElse(null))
                    .filter(java.util.Objects::nonNull)
                    .toList();
            default -> throw new AccessDeniedException("Only companies and supervisors have submissions.");
        };
    }

    /** R5 adverts owned by the caller's university, with university tenancy from session. */
    public List<Vacancy> listUniversityAdverts(UserEntity actor) {
        if (!"SUPERVISOR".equals(actor.getRole().name()) || actor.getUniversityId() == null) {
            throw new AccessDeniedException("A university-linked supervisor account is required.");
        }
        return shareRepository.findByUniversityIdOrderBySharedAtDesc(actor.getUniversityId()).stream()
                .map(share -> vacancyRepository.findById(share.getVacancyId()).orElse(null))
                .filter(Objects::nonNull)
                .filter(vacancy -> vacancy.getOrigin() == Vacancy.Origin.UNIVERSITY)
                .distinct()
                .toList();
    }

    /** Create a university-local share and its complete audit/notification fan-out. */
    void publishLocalUniversityShare(UserEntity actor, Vacancy advert) {
        Long universityId = actor.getUniversityId();
        OpportunityShare share = new OpportunityShare();
        share.setVacancyId(advert.getId());
        share.setUniversityId(universityId);
        share.setStatus(OpportunityShare.Status.SHARED);
        share.setSharedBy(actor.getId());
        share.setTargetProgrammeIds(advert.getTargetProgrammeIds());
        share.setTargetDepartmentIds(advert.getTargetDepartmentIds());
        share.setTargetYearOfStudy(advert.getTargetYearOfStudy());
        OpportunityShare savedShare = shareRepository.save(share);

        OpportunityStatusHistory history = new OpportunityStatusHistory();
        history.setVacancyId(advert.getId());
        history.setUniversityId(universityId);
        history.setRelayType(OpportunityStatusHistory.RELAY_SHARE);
        history.setFromStatus(null);
        history.setToStatus(OpportunityShare.Status.SHARED.name());
        history.setChangedBy(actor.getId());
        historyRepository.save(history);

        notificationService.notify(supervisorIds(universityId), "OPPORTUNITY_PUBLISHED",
                "New university opportunity published",
                "\"" + advert.getTitle() + "\" is now available to eligible students.",
                "/university/opportunities");
        notificationService.notifyFanout(matchingStudentIds(savedShare), "OPPORTUNITY_SHARED",
                "New internship opportunity",
                "\"" + advert.getTitle() + "\" is available at your university.",
                "/student/dashboard");
        auditLogService.log(actor.getUsername(), actor.getRole().name(), "OPPORTUNITY_PUBLISHED",
                "OpportunityShare", "University opportunity " + advert.getId()
                        + " published to university " + universityId + " and eligible students", null);
    }

    public java.util.List<Vacancy> listSuperAdminAdverts(UserEntity actor) {
        if (!Boolean.TRUE.equals(actor.getSuperAdmin())) {
            throw new AccessDeniedException("Only a super admin can manage externally sourced adverts.");
        }
        return vacancyRepository.findAll().stream()
                .filter(v -> v.getOrigin() == Vacancy.Origin.SUPER_ADMIN)
                .sorted(Comparator.comparing(Vacancy::getId).reversed())
                .toList();
    }

    /** All central/legacy opportunity publications and their university/feed status. */
    public List<OpportunityDistributionRow> listOpportunityDistribution(UserEntity actor) {
        if (!Boolean.TRUE.equals(actor.getSuperAdmin())) {
            throw new AccessDeniedException("Only a super admin can view opportunity distribution.");
        }
        List<OpportunityOffer> offers = offerRepository.findAllByOrderByOfferedAtDesc();
        if (offers.isEmpty()) return List.of();

        Map<Long, Vacancy> adverts = vacancyRepository.findAllById(
                offers.stream().map(OpportunityOffer::getVacancyId).distinct().toList())
                .stream().collect(java.util.stream.Collectors.toMap(Vacancy::getId, Function.identity()));
        List<Integer> universityIds = offers.stream().map(OpportunityOffer::getUniversityId)
                .filter(Objects::nonNull).distinct().map(Math::toIntExact).toList();
        Map<Integer, com.example.demo.university.University> universities =
                universityRepository.findAllById(universityIds).stream()
                        .collect(java.util.stream.Collectors.toMap(
                                com.example.demo.university.University::getUniversityId, Function.identity()));
        List<Long> offerIds = offers.stream().map(OpportunityOffer::getId).toList();
        Map<Long, OpportunityShare> shares = shareRepository.findByOfferIdIn(offerIds).stream()
                .collect(java.util.stream.Collectors.toMap(OpportunityShare::getOfferId, Function.identity(),
                        (first, ignored) -> first));

        return offers.stream().map(offer -> {
            Vacancy advert = adverts.get(offer.getVacancyId());
            com.example.demo.university.University university =
                    universities.get(Math.toIntExact(offer.getUniversityId()));
            OpportunityShare share = shares.get(offer.getId());
            return new OpportunityDistributionRow(
                    offer.getId(), offer.getVacancyId(), advert == null ? "Unavailable opportunity" : advert.getTitle(),
                    advert == null ? null : advert.getExternalOrgName(), offer.getUniversityId(),
                    university == null ? "Unknown university" : university.getFullName(),
                    university == null ? null : university.getShortForm(), offer.getStatus().name(),
                    offer.getOfferedAt(), offer.getRespondedAt(), offer.getResponseNote(),
                    share == null ? "NOT_SHARED" : share.getStatus().name(),
                    share == null ? null : share.getSharedAt(), share == null ? null : share.getClosedAt(),
                    advert == null ? "UNKNOWN" : advert.getStatus().name());
        }).toList();
    }

    /**
     * S4.1: {@code GET /inbox} — the queue of everything still awaiting a verdict
     * ({@code PENDING_REVIEW} + {@code UNVERIFIED}), newest first.
     *
     * <p>The door is the {@code super_admin} flag itself, not merely the
     * {@code ADMIN} role: a plain admin without the flag submits adverts like any
     * other persona (see {@link #derive}) and must not read the queue they could
     * then vote on — R1's headline is that <b>a student can never see a company's
     * submission</b>, and the same logic runs down the rest of the roster: a
     * company never sees a rival's rows, a supervisor never sees another
     * university's queue. The controller narrows the authorities to
     * {@code ADMIN} first; this check is the super-admin half [H6].
     */
    public List<Vacancy> listInbox(UserEntity actor) {
        if (!Boolean.TRUE.equals(actor.getSuperAdmin())) {
            throw new AccessDeniedException("Only a super admin can read the moderation inbox.");
        }
        return vacancyRepository.findByStatusAndVerificationStatus(Vacancy.Status.PENDING_REVIEW,
                Vacancy.VerificationStatus.UNVERIFIED)
                .stream()
                .sorted(Comparator.comparing(Vacancy::getId).reversed())
                .toList();
    }

    /**
     * S5.1 (plan §6.2): {@code POST /{id}/offers} — the super admin broadcasting a
     * published advert to a chosen set of universities (R3).
     *
     * <p>Order matters and is the same three questions the S2.1 engine asks:
     * role first ({@code super_admin} flag, 403 — a plain {@code ADMIN} passes
     * the controller's authority gate and is refused here [H6]), then the
     * advert itself (404 when it does not exist, **409 unless it is both
     * {@code PUBLISHED} and {@code VERIFIED}** — an unmoderated or dead advert
     * is not ours to broadcast), then the body: every id must name a real university (400,
     * checked for the whole batch **before** anything is written so a bad id
     * cannot leave a half-made broadcast), and any pair the unique constraint
     * already holds is a 409 rather than a duplicate row two inboxes would
     * both act on.
     *
     * <p>This is the central publish action: every target gets a paired offer
     * and live share, history rows, university notice, eligible-student notice,
     * and audit entry in this transaction. The university set and student
     * recipients are both resolved server-side; university ids are validated
     * before any writes.
     */
    public List<OpportunityOffer> offerToUniversities(UserEntity actor, Long vacancyId,
            OpportunityOfferCreateRequest request) {
        if (!Boolean.TRUE.equals(actor.getSuperAdmin())) {
            throw new AccessDeniedException("Only a super admin can publish an opportunity to universities.");
        }
        Vacancy advert = vacancyRepository.findById(vacancyId)
                .orElseThrow(() -> new java.util.NoSuchElementException("Opportunity not found."));
        if (advert.getStatus() != Vacancy.Status.PUBLISHED) {
            throw new IllegalStateException(
                    "Only a published opportunity can be published to universities.");
        }
        if (advert.getVerificationStatus() != Vacancy.VerificationStatus.VERIFIED) {
            throw new IllegalStateException(
                    "Only a verified opportunity can be offered to universities.");
        }

        List<Long> targets = request.universityIds() == null
                ? List.of()
                : request.universityIds().stream()
                        .filter(java.util.Objects::nonNull)
                        .distinct()
                        .toList();
        if (targets.isEmpty()) {
            throw new IllegalArgumentException("Choose at least one university to publish this opportunity to.");
        }
        if (request.note() != null && request.note().length() > 500) {
            throw new IllegalArgumentException("An offer note may not exceed 500 characters.");
        }
        requireExistingUniversities(targets);

        List<OpportunityOffer> created = new java.util.ArrayList<>();
        for (Long universityId : targets) {
            if (offerRepository.existsByVacancyIdAndUniversityId(vacancyId, universityId)
                    || shareRepository.existsByVacancyIdAndUniversityId(vacancyId, universityId)) {
                throw new IllegalStateException(
                        "This opportunity has already been published to university " + universityId + ".");
            }
        }
        for (Long universityId : targets) {
            created.add(publishOffer(actor, advert, universityId, request.note()));
        }
        return created;
    }

    /**
     * S6.2 (plan §6.3): {@code GET /submissions} — the review queue of R6
     * proposals awaiting this university's verdict, {@code universityId} forced
     * from the session [H7]. Only {@code PENDING} rows are queue: a decided one
     * is history, and showing it would invite a second answer the closed map
     * refuses anyway.
     */
    public List<OpportunitySubmission> listSubmissions(UserEntity actor) {
        if (actor.getUniversityId() == null) {
            throw new AccessDeniedException("Your account is not linked to a university.");
        }
        return submissionRepository.findByUniversityIdAndStatusOrderBySubmittedAtAsc(
                actor.getUniversityId(), OpportunitySubmission.Status.PENDING);
    }

    /**
     * S5.2 (plan §6.3): {@code GET /offers} — the offers addressed to the
     * session's own university, {@code universityId} forced from the session
     * (the request carries no id to scope by [H9]). A supervisor without a
     * university has no inbox to read and is refused rather than shown
     * everyone else's.
     */
    public List<OpportunityOffer> listOffers(UserEntity actor) {
        if (actor.getUniversityId() == null) {
            throw new AccessDeniedException("Your account is not linked to a university.");
        }
        return offerRepository.findByUniversityIdOrderByOfferedAtDesc(actor.getUniversityId()).stream()
                // Central publications have their own university share list; this
                // endpoint remains the inbox for legacy offers that need a response.
                .filter(offer -> offer.getStatus() != OpportunityOffer.Status.PUBLISHED)
                .toList();
    }

    /**
     * S6.3 (plan §6.3): {@code GET /shared} — what this university has put in
     * front of its own students, newest first. The university is forced from
     * the session [H7]: the request carries no id to scope by, and an account
     * with no university has no shares to read and is refused rather than
     * shown everyone else's (same rule as {@link #listOffers}).
     */
    public List<OpportunityShare> listShares(UserEntity actor) {
        if (actor.getUniversityId() == null) {
            throw new AccessDeniedException("Your account is not linked to a university.");
        }
        return shareRepository.findByUniversityIdOrderBySharedAtDesc(actor.getUniversityId()).stream()
                .peek(share -> vacancyRepository.findById(share.getVacancyId()).ifPresent(advert -> {
                    share.setTitle(advert.getTitle());
                    share.setExternalOrgName(advert.getExternalOrgName());
                }))
                .toList();
    }

    /**
     * S6.4 (plan §6.4): {@code GET /api/opportunities} — the R7 feed, the only
     * advert read a student ever gets on this surface.
     *
     * <p>Four predicates, in the order they are cheap to reject on:
     *
     * <ol>
     *   <li><b>live share at <i>my</i> university</b> — the repository method
     *       carries {@code universityId} (forced from the session [H7], never the
     *       request) and {@code status=SHARED} in its very signature, so a
     *       {@code CLOSED} share a university deliberately pulled cannot come
     *       back [H4];</li>
     *   <li><b>advert {@code PUBLISHED}</b> — a share can be live while the
     *       advert was later withdrawn; the feed shows neither [H4];</li>
     *   <li><b>not past the deadline</b> — the feed is a browse list of what can
     *       still be applied to; an advert whose deadline passed is stale, not
     *       hidden from the addressed student (see {@link #feedItem});</li>
     *   <li><b>targeting match</b> — the share's narrowed audience (§5.8) is
     *       matched against <i>this</i> student's programme/department/year
     *       [H2]. Empty targeting on the share means "all of my students".
     *       An advert-level target that a share narrowed away never reaches
     *       here, because §5.8 guarantees the share is a subset of it.
     * </ol>
     *
     * <p>Everything zero-filled (§2.6): {@code applied} is {@code false} and
     * {@code applicationCount} is {@code 0} until proven by rows, so the UI
     * beside the card never interpolates a missing count. Another university's
     * share, a targeting-mismatched row and a stale row are all simply absent —
     * the list never discloses that they exist.
     */
    public List<OpportunityFeedItem> listFeed(UserEntity actor) {
        Long universityId = actor.getUniversityId();
        if (universityId == null) {
            throw new AccessDeniedException("Your account is not linked to a university.");
        }
        Student viewer = requireStudent(actor);
        java.util.Set<Long> appliedTo = appliedVacancyIds(viewer);
        java.util.List<OpportunityFeedItem> feed = new java.util.ArrayList<>();
        for (OpportunityShare share : shareRepository
                .findByUniversityIdAndStatusOrderBySharedAtDesc(universityId, OpportunityShare.Status.SHARED)) {
            Vacancy advert = vacancyRepository.findById(share.getVacancyId()).orElse(null);
            if (advert == null || advert.getStatus() != Vacancy.Status.PUBLISHED) {
                continue;
            }
            if (!eligibilityService.isEligible(advert, share, viewer)) {
                continue;
            }
            feed.add(toFeedItem(share, advert, appliedTo));
        }
        return feed;
    }

    /**
     * S6.4 (plan §6.4): {@code GET /api/opportunities/{id}} — 404 unless a live
     * share addresses this viewer [H3].
     *
     * <p>The read gate itself is the S2.3 resolver ({@link OpportunityAudienceResolver#requireVisible}):
     * a guessed id for an unshared advert, another university's share, a closed
     * share and a non-published advert are all the same 404 — never a 403, so
     * the endpoint cannot be used as an existence oracle. On top of that this
     * service re-anchors the share row to the session's university and applies
     * the same targeting match as the feed: a share narrowed to "year 3 only"
     * does not address a year 2 student, and a student outside the audience
     * must not be able to read the advert by id [H2].
     *
     * The same eligibility decision used by the feed and application path
     * applies here, including deadline. Existing applications retain their own
     * application and placement records when the advert expires.
     */
    public OpportunityDetail feedItem(UserEntity actor, Long vacancyId) {
        Vacancy advert = audienceResolver.requireVisible(actor, vacancyId);
        Long universityId = actor.getUniversityId();
        OpportunityShare share = universityId == null ? null
                : shareRepository.findByVacancyIdAndUniversityId(vacancyId, universityId)
                        .filter(row -> row.getStatus() == OpportunityShare.Status.SHARED)
                        .orElse(null);
        if (share == null) {
            throw new java.util.NoSuchElementException("Opportunity not found.");
        }
        Student viewer = requireStudent(actor);
        if (!eligibilityService.isEligible(advert, share, viewer)) {
            throw new java.util.NoSuchElementException("Opportunity not found.");
        }
        return toDetail(actor, share, advert, appliedVacancyIds(viewer));
    }

    /** Role-scoped detail for the university that received, submitted or shared an advert. */
    public OpportunityDetail universityDetail(UserEntity actor, Long vacancyId) {
        Vacancy advert = audienceResolver.requireVisible(actor, vacancyId);
        if (!"SUPERVISOR".equals(actor.getRole().name())
                || audienceResolver.capacityOf(actor, advert) != OpportunityAudienceResolver.Capacity.UNIVERSITY) {
            throw new java.util.NoSuchElementException("Opportunity not found.");
        }
        OpportunityShare share = actor.getUniversityId() == null ? null
                : shareRepository.findByVacancyIdAndUniversityId(vacancyId, actor.getUniversityId()).orElse(null);
        return toDetail(actor, share, advert, Set.of());
    }

    /** The viewer's {@code students} row — targeting questions are unanswerable without it. */
    private Student requireStudent(UserEntity actor) {
        Student student = studentRepository.findByUserId(actor.getId())
                .orElseThrow(() -> new AccessDeniedException("Your account has no student record."));
        if (!Objects.equals(actor.getUniversityId(), student.getUniversityId())) {
            throw new AccessDeniedException("Your student record is not linked to this university account.");
        }
        return student;
    }

    /** Which adverts this student already applied to — the {@code applied} flag's whole source. */
    private java.util.Set<Long> appliedVacancyIds(Student viewer) {
        return applicationRepository.findByStudentId(viewer.getId()).stream()
                .map(Application::getVacancyId)
                .collect(java.util.stream.Collectors.toSet());
    }

    /**
     * [H2]: does this share address <i>this</i> student? An empty (or blank)
     * targeting column on the share means "every one of my students"; a
     * populated one must contain the student's own value, and a student missing
     * that attribute entirely cannot be confirmed into a narrowed audience.
     */
    /** One feed row — the share says why it is here, the advert says what it is, the viewer says what applies. */
    private OpportunityFeedItem toFeedItem(OpportunityShare share, Vacancy advert,
            java.util.Set<Long> appliedTo) {
        return new OpportunityFeedItem(advert.getId(), share == null ? null : share.getId(), advert.getTitle(),
                advert.getDescription(), advert.getLocation(), advert.getExternalOrgName(),
                advert.getWorkMode() == null ? null : advert.getWorkMode().name(),
                advert.getDeadline(), advert.getStatus().name(), share == null ? null : share.getSharedAt(),
                share == null ? null : share.getNote(),
                appliedTo.contains(advert.getId()),
                (int) applicationRepository.countByVacancyId(advert.getId()));
    }

    private OpportunityDetail toDetail(UserEntity actor, OpportunityShare share, Vacancy advert,
            java.util.Set<Long> appliedTo) {
        OpportunityFeedItem feed = toFeedItem(share, advert, appliedTo);
        return new OpportunityDetail(feed.id(), feed.title(), feed.description(),
                feed.location(), feed.externalOrgName(), feed.workMode(), feed.deadline(), feed.status(),
                feed.sharedAt(), feed.shareNote(), feed.applied(), feed.applicationCount(),
                advert.getResponsibilities(), advert.getDeliverablesExpected(), advert.getBenefits(),
                advert.getRequiredSkills(), advert.getNiceToHave(), advert.getToolsTechnologies(),
                advert.getSafetyOrientationRequired(), advert.getSafetyNotes(), advert.getCountry(),
                advert.getCity(), advert.getAddressDetail(), advert.getDurationWeeks(), advert.getStartDate(),
                advert.getEndDate(), advert.getIsPaid(), advert.getStipendAmount(), advert.getStipendCurrency(),
                advert.getStipendPeriod(), advert.getEligibilityNotes(), advert.getContactPersonName(),
                advert.getContactRole(), advert.getContactEmail(), advert.getContactPhone(),
                advert.getApplicationInstructions(), advert.getApplicationEmail(), advert.getApplicationPhone(),
                advert.getApplicationUrl(), advert.getRequiredAttachments(), advert.getApplicationQuestions(),
                advert.getApplicationRequiredDocuments(),
                attachmentService.list(actor, advert.getId()));
    }

    /**
     * §2.5: {@code University.universityId} is an {@code Integer} while offers
     * carry a {@code Long} — the conversion happens once, here, and an id that
     * cannot be a real university row is refused rather than wrapped.
     */
    private void requireExistingUniversities(List<Long> universityIds) {
        for (Long id : universityIds) {
            if (id == null || id < 1 || id > Integer.MAX_VALUE
                    || !universityRepository.existsById(id.intValue())) {
                throw new IllegalArgumentException("Unknown university: " + id);
            }
        }
    }

    /** One central publication row. Offer and share remain paired for audit and compatibility. */
    private OpportunityOffer publishOffer(UserEntity actor, Vacancy advert, Long universityId,
            String note) {
        OpportunityOffer offer = new OpportunityOffer();
        offer.setVacancyId(advert.getId());
        offer.setUniversityId(universityId);
        offer.setNote(note);
        offer.setOfferedBy(actor.getId());
        offer.setOfferedAt(LocalDateTime.now());
        offer.setStatus(OpportunityOffer.Status.PUBLISHED);
        OpportunityOffer saved = offerRepository.save(offer);

        OpportunityStatusHistory row = new OpportunityStatusHistory();
        row.setVacancyId(advert.getId());
        row.setUniversityId(universityId);
        row.setRelayType(OpportunityStatusHistory.RELAY_OFFER);
        row.setFromStatus(null);
        row.setToStatus("PUBLISHED");
        row.setChangedBy(actor.getId());
        historyRepository.save(row);

        OpportunityShare share = new OpportunityShare();
        share.setVacancyId(advert.getId());
        share.setUniversityId(universityId);
        share.setOfferId(saved.getId());
        share.setStatus(OpportunityShare.Status.SHARED);
        share.setNote(note == null || note.isBlank() ? null : note.trim());
        share.setSharedBy(actor.getId());
        share.setTargetProgrammeIds(advert.getTargetProgrammeIds());
        share.setTargetDepartmentIds(advert.getTargetDepartmentIds());
        share.setTargetYearOfStudy(advert.getTargetYearOfStudy());
        OpportunityShare savedShare = shareRepository.save(share);

        OpportunityStatusHistory shareHistory = new OpportunityStatusHistory();
        shareHistory.setVacancyId(advert.getId());
        shareHistory.setUniversityId(universityId);
        shareHistory.setRelayType(OpportunityStatusHistory.RELAY_SHARE);
        shareHistory.setFromStatus(null);
        shareHistory.setToStatus(OpportunityShare.Status.SHARED.name());
        shareHistory.setChangedBy(actor.getId());
        historyRepository.save(shareHistory);

        notificationService.notify(supervisorIds(universityId), "OPPORTUNITY_PUBLISHED",
                "New opportunity published to your students",
                "\"" + advert.getTitle() + "\" is now available to eligible students at your university.",
                "/university/opportunities");
        notificationService.notifyFanout(matchingStudentIds(savedShare), "OPPORTUNITY_SHARED",
                "New internship opportunity",
                "\"" + advert.getTitle() + "\" is available at your university.",
                "/student/dashboard");
        auditLogService.log(actor.getUsername(), actor.getRole().name(), "OPPORTUNITY_PUBLISHED",
                "OpportunityShare", "Opportunity " + advert.getId() + " published to university "
                        + universityId + " and its eligible students", null);
        return saved;
    }

    /** Student recipients are resolved server-side from the advert/share audience. */
    private List<Long> matchingStudentIds(OpportunityShare share) {
        Set<Integer> programmes = csvInts(share.getTargetProgrammeIds());
        Set<Integer> departments = csvInts(share.getTargetDepartmentIds());
        Set<Integer> years = csvInts(share.getTargetYearOfStudy());
        return studentRepository.findByUniversityId(share.getUniversityId()).stream()
                .filter(student -> matches(programmes, student.getProgrammeId()))
                .filter(student -> matches(departments, student.getDepartmentId()))
                .filter(student -> matches(years, student.getYearOfStudy()))
                .map(Student::getUserId).filter(Objects::nonNull).distinct().toList();
    }

    private boolean matches(Set<Integer> filter, Long value) {
        return filter.isEmpty() || (value != null && filter.contains(value.intValue()));
    }

    private boolean matches(Set<Integer> filter, Integer value) {
        return filter.isEmpty() || (value != null && filter.contains(value));
    }

    private Set<Integer> csvInts(String csv) {
        if (csv == null || csv.isBlank()) return Set.of();
        Set<Integer> parsed = new java.util.LinkedHashSet<>();
        for (String raw : csv.split(",")) {
            try { parsed.add(Integer.parseInt(raw.trim())); }
            catch (NumberFormatException ignored) { /* malformed legacy targeting is unrestricted */ }
        }
        return parsed;
    }

    /** Session decides [H5][H6][H8] — the request's own origin/status/companyId are never read. */
    private Derived derive(UserEntity actor, OpportunityCreateRequest request) {
        return switch (actor.getRole().name()) {
            case "COMPANY" -> {
                if (actor.getCompanyId() == null) {
                    throw new AccessDeniedException("Your account is not linked to a company.");
                }
                // L8: the company id is the session's, whatever the body claims.
                yield new Derived(Vacancy.Origin.COMPANY, Vacancy.Status.PENDING_REVIEW,
                        Vacancy.VerificationStatus.UNVERIFIED, actor.getCompanyId(), true);
            }
            case "SUPERVISOR" -> {
                if (actor.getUniversityId() == null) {
                    // A proposal has to land somewhere: no university, no pipeline.
                    throw new AccessDeniedException("Your account is not linked to a university.");
                }
                yield universitySourced(request)
                        ? new Derived(Vacancy.Origin.UNIVERSITY, Vacancy.Status.PUBLISHED,
                                Vacancy.VerificationStatus.VERIFIED, null, false)
                        : new Derived(Vacancy.Origin.SUPERVISOR, Vacancy.Status.PENDING_REVIEW,
                                Vacancy.VerificationStatus.UNVERIFIED, null, true);
            }
            case "ADMIN" -> {
                boolean moderator = Boolean.TRUE.equals(actor.getSuperAdmin());
                yield moderator
                        ? new Derived(Vacancy.Origin.SUPER_ADMIN, Vacancy.Status.PUBLISHED,
                                Vacancy.VerificationStatus.VERIFIED, null, false)
                        : new Derived(Vacancy.Origin.SUPER_ADMIN, Vacancy.Status.PENDING_REVIEW,
                                Vacancy.VerificationStatus.UNVERIFIED, null, true);
            }
            default -> throw new AccessDeniedException("Your role cannot submit opportunities.");
        };
    }

    private boolean universitySourced(OpportunityCreateRequest request) {
        if (request.sourceKind() == null || request.sourceKind().isBlank()) {
            return false;
        }
        return Vacancy.SourceKind.UNIVERSITY_SOURCED == parseSourceKind(request.sourceKind());
    }

    private Vacancy.SourceKind resolveSourceKind(UserEntity actor, OpportunityCreateRequest request) {
        String provided = request.sourceKind();
        if (provided != null && !provided.isBlank()) {
            return parseSourceKind(provided);
        }
        return switch (actor.getRole().name()) {
            case "COMPANY" -> Vacancy.SourceKind.COMPANY_DIRECT;
            case "ADMIN" -> Vacancy.SourceKind.EXTERNAL_OFFER;
            default -> universitySourced(request)
                    ? Vacancy.SourceKind.UNIVERSITY_SOURCED
                    : Vacancy.SourceKind.SUPERVISOR_SOURCED;
        };
    }

    private Vacancy.SourceKind parseSourceKind(String raw) {
        try {
            return Vacancy.SourceKind.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unknown source kind: " + raw);
        }
    }

    /** R2's "legit offer" must have evidence recorded — the verdict is only as good as its basis. */
    private void requireSourceEvidence(OpportunityCreateRequest request) {
        if (request.sourceReference() == null || request.sourceReference().isBlank()) {
            throw new IllegalArgumentException(
                    "A sourced opportunity must record its source reference — where the offer was found.");
        }
    }

    private boolean requiresSourceReference(UserEntity actor, Vacancy.SourceKind sourceKind) {
        return "ADMIN".equals(actor.getRole().name())
                || sourceKind == Vacancy.SourceKind.EXTERNAL_OFFER
                || sourceKind == Vacancy.SourceKind.REFERRAL;
    }

    private void validateLogistics(OpportunityCreateRequest request) {
        if (request.startDate() != null && request.endDate() != null
                && request.endDate().isBefore(request.startDate())) {
            throw new IllegalArgumentException("End date must not be before the start date.");
        }
        if (request.durationWeeks() != null && request.durationWeeks() <= 0) {
            throw new IllegalArgumentException("Duration must be at least one week.");
        }
        if (request.slots() != null && request.slots() <= 0) {
            throw new IllegalArgumentException("Slots must be a positive number; use null for unlimited capacity.");
        }
        if (request.workMode() != null && !request.workMode().isBlank()) {
            try {
                Vacancy.WorkMode.valueOf(request.workMode().trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                throw new IllegalArgumentException("Unknown work mode: " + request.workMode());
            }
        }
    }

    /**
     * [H7]: targeting is an academic claim, so only a university may make one, and
     * only about its own units. The {@code Long} session id is converted to the
     * {@code Integer} the academic tables use exactly once, here (§2.5).
     */
    private void validateTargeting(UserEntity actor, OpportunityCreateRequest request) {
        List<String> schools = parseIds(request.targetSchoolIds());
        List<String> departments = parseIds(request.targetDepartmentIds());
        List<String> programmes = parseIds(request.targetProgrammeIds());
        if (schools.isEmpty() && departments.isEmpty() && programmes.isEmpty()) {
            return;
        }
        if (actor.getUniversityId() == null) {
            throw new IllegalArgumentException(
                    "Targeting can only be chosen by a university — it names its own schools, departments and programmes.");
        }
        int universityId = actor.getUniversityId().intValue();
        Set<Integer> ownSchools = schoolRepository.findByUniversityId(universityId).stream()
                .map(School::getSchoolId).collect(java.util.stream.Collectors.toSet());
        Set<Integer> ownDepartments = departmentRepository.findByUniversityId(universityId).stream()
                .map(Department::getDepartmentId).collect(java.util.stream.Collectors.toSet());
        Set<Integer> ownProgrammes = programmeRepository.findByUniversityId(universityId).stream()
                .map(Programme::getProgrammeId).collect(java.util.stream.Collectors.toSet());
        requireWithinUniversity(schools, ownSchools, "school");
        requireWithinUniversity(departments, ownDepartments, "department");
        requireWithinUniversity(programmes, ownProgrammes, "programme");
    }

    private List<String> parseIds(String csv) {
        if (csv == null || csv.isBlank()) {
            return List.of();
        }
        return List.of(csv.split(","));
    }

    private void requireWithinUniversity(List<String> requested, Set<Integer> own, String noun) {
        for (String raw : requested) {
            String value = raw.trim();
            if (value.isEmpty()) {
                continue;
            }
            final int id;
            try {
                id = Integer.parseInt(value);
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("Targeting " + noun + " ids must be comma-separated numbers.");
            }
            if (!own.contains(id)) {
                throw new IllegalArgumentException(
                        "Targeting " + noun + " " + id + " does not belong to your university.");
            }
        }
    }

    private void copyAwareness(OpportunityCreateRequest request, Vacancy advert) {
        advert.setResponsibilities(request.responsibilities());
        advert.setDeliverablesExpected(request.deliverablesExpected());
        advert.setBenefits(request.benefits());
        advert.setRequiredSkills(request.requiredSkills());
        advert.setNiceToHave(request.niceToHave());
        advert.setToolsTechnologies(request.toolsTechnologies());
        advert.setSafetyOrientationRequired(Boolean.TRUE.equals(request.safetyOrientationRequired()));
        advert.setSafetyNotes(request.safetyNotes());
    }

    private void copyLogistics(OpportunityCreateRequest request, Vacancy advert) {
        if (request.workMode() != null && !request.workMode().isBlank()) {
            advert.setWorkMode(Vacancy.WorkMode.valueOf(request.workMode().trim().toUpperCase(Locale.ROOT)));
        }
        advert.setCountry(request.country());
        advert.setCity(request.city());
        advert.setAddressDetail(request.addressDetail());
        advert.setDurationWeeks(request.durationWeeks());
        advert.setStartDate(request.startDate());
        advert.setEndDate(request.endDate());
        advert.setIsPaid(request.isPaid());
        advert.setStipendAmount(request.stipendAmount());
        advert.setStipendCurrency(request.stipendCurrency());
        advert.setStipendPeriod(request.stipendPeriod());
    }

    private void copyTargetingAndContact(OpportunityCreateRequest request, Vacancy advert) {
        advert.setTargetSchoolIds(request.targetSchoolIds());
        advert.setTargetDepartmentIds(request.targetDepartmentIds());
        advert.setTargetProgrammeIds(request.targetProgrammeIds());
        advert.setTargetYearOfStudy(request.targetYearOfStudy());
        advert.setTargetDegreeLevels(request.targetDegreeLevels());
        advert.setMinCgpa(request.minCgpa());
        advert.setSlots(request.slots());
        advert.setEligibilityNotes(request.eligibilityNotes());
        advert.setContactPersonName(request.contactPersonName());
        advert.setContactRole(request.contactRole());
        advert.setContactEmail(request.contactEmail());
        advert.setContactPhone(request.contactPhone());
        advert.setApplicationInstructions(request.applicationInstructions());
        advert.setApplicationEmail(request.applicationEmail());
        advert.setApplicationPhone(request.applicationPhone());
        advert.setApplicationUrl(request.applicationUrl());
        advert.setRequiredAttachments(request.requiredAttachments());
        advert.setApplicationQuestions(request.applicationQuestions());
        advert.setApplicationRequiredDocuments(request.applicationRequiredDocuments());
    }

    private List<Long> superAdminIds() {
        return userRepository.findBySuperAdminTrue().stream().map(UserEntity::getId).toList();
    }

    private List<Long> supervisorIds(Long universityId) {
        if (universityId == null) {
            return List.of();
        }
        return userRepository.findByUniversityIdAndRole(universityId, com.example.demo.auth.Role.SUPERVISOR)
                .stream().map(UserEntity::getId).toList();
    }
}
