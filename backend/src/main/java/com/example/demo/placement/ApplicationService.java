package com.example.demo.placement;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.LinkedHashSet;
import java.nio.file.Files;
import java.nio.file.Path;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.core.io.UrlResource;

import com.example.demo.audit.AuditLogService;
import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;
import com.example.demo.notification.NotificationService;
import com.example.demo.student.Student;
import com.example.demo.student.StudentRepository;
import com.example.demo.document.FileStorageService;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * PC9 (D3, part 2): the application lifecycle — submit, review, shortlist,
 * accept / reject / withdraw — plus the two read models (applicant list and
 * funnel) that every query is scoped through.
 *
 * <p>Two invariants carry the PC9 tests:
 * <ul>
 *   <li><b>Only legal transitions.</b> {@link #ALLOWED} is a closed map;
 *       anything not listed — including any move out of a terminal status —
 *       is {@code 409}. Terminal states map to an empty set on purpose so a
 *       late edit cannot resurrect an accepted application.</li>
 *   <li><b>Scope decides visibility.</b> Reads and transitions resolve through
 *       the same scope: admin → everything; company → its own rows only;
 *       student → their own rows only. A competing company's id simply isn't
 *       in scope, so its applicants' PII never leaves the server for it.</li>
 * </ul>
 */
@Service
@Transactional
public class ApplicationService {
    private static final ObjectMapper JSON = new ObjectMapper();

    /**
     * The complete legal-transition table. SUBMITTED is the only non-terminal
     * state a student may leave voluntarily (withdraw); review decisions belong
     * to the company or an admin.
     */
    private static final Map<Application.Status, List<Application.Status>> ALLOWED = new EnumMap<>(Application.Status.class);

    static {
        ALLOWED.put(Application.Status.SUBMITTED, List.of(
                Application.Status.REVIEWING, Application.Status.REJECTED, Application.Status.WITHDRAWN));
        ALLOWED.put(Application.Status.REVIEWING, List.of(
                Application.Status.SHORTLISTED, Application.Status.REJECTED, Application.Status.WITHDRAWN));
        ALLOWED.put(Application.Status.SHORTLISTED, List.of(
                Application.Status.ACCEPTED, Application.Status.REJECTED, Application.Status.WITHDRAWN));
        ALLOWED.put(Application.Status.ACCEPTED, List.of());
        ALLOWED.put(Application.Status.REJECTED, List.of());
        ALLOWED.put(Application.Status.WITHDRAWN, List.of());
    }

    private final ApplicationRepository applicationRepository;
    private final VacancyRepository vacancyRepository;
    private final StudentRepository studentRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;
    private final PlacementPipelineService placementPipelineService;
    private final OpportunityTransitionService opportunityTransitionService;
    private final OpportunityEligibilityService eligibilityService;
    private final OpportunityShareRepository shareRepository;
    private final ApplicationDocumentRepository documentRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final FileStorageService fileStorageService;

    public ApplicationService(ApplicationRepository applicationRepository, VacancyRepository vacancyRepository,
            StudentRepository studentRepository, UserRepository userRepository,
            NotificationService notificationService, AuditLogService auditLogService,
            PlacementPipelineService placementPipelineService,
            OpportunityTransitionService opportunityTransitionService,
            OpportunityEligibilityService eligibilityService,
            OpportunityShareRepository shareRepository,
            ApplicationDocumentRepository documentRepository,
            ApplicationStatusHistoryRepository historyRepository,
            FileStorageService fileStorageService) {
        this.applicationRepository = applicationRepository;
        this.vacancyRepository = vacancyRepository;
        this.studentRepository = studentRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
        this.placementPipelineService = placementPipelineService;
        this.opportunityTransitionService = opportunityTransitionService;
        this.eligibilityService = eligibilityService;
        this.shareRepository = shareRepository;
        this.documentRepository = documentRepository;
        this.historyRepository = historyRepository;
        this.fileStorageService = fileStorageService;
    }

    /**
     * PC9: a student applies to a vacancy. The company link is copied from the
     * VACANCY (never from the body — L8); duplicate applications are a 409;
     * closed vacancies refuse new applications.
     *
     * <p>The gate asks {@link Vacancy.Status#acceptsApplications()} rather than
     * comparing against the literal {@code "OPEN"}. That comparison was correct while
     * every live advert happened to spell its status {@code "OPEN"}; the moment the
     * vocabulary grew a {@code PUBLISHED} state, a correctly published advert would
     * have been refused here — a 409 with no compile error and no failing test,
     * because every apply fixture used the legacy spelling. Deciding admissibility as
     * a question about a named state keeps that from being possible again.
     */
    public ApplicationDto apply(UserEntity actor, Long vacancyId, String note) {
        return apply(actor, vacancyId, note, List.of(), List.of(), List.of());
    }

    /** Submit a complete packet; labels are checked against the advert's stated checklist. */
    public ApplicationDto apply(UserEntity actor, Long vacancyId, String note,
            List<String> labels, List<MultipartFile> files) {
        return apply(actor, vacancyId, note, List.of(), labels, files);
    }

    public ApplicationDto apply(UserEntity actor, Long vacancyId, String note, List<String> answers,
            List<String> labels, List<MultipartFile> files) {
        Vacancy vacancy = vacancyRepository.findByIdForUpdate(vacancyId)
                .orElseThrow(() -> new NoSuchElementException("Vacancy not found."));
        if (vacancy.getStatus() == null || !vacancy.getStatus().acceptsApplications()) {
            throw new IllegalStateException("This vacancy is no longer open.");
        }
        if (vacancy.getDeadline() != null
                && vacancy.getDeadline().isBefore(java.time.LocalDate.now(java.time.ZoneId.of("Africa/Kampala")))) {
            throw new IllegalStateException("The application deadline has passed.");
        }
        Student student = studentRepository.findByUserId(actor.getId())
                .orElseThrow(() -> new IllegalStateException("Your account has no student record."));
        OpportunityShare share = student.getUniversityId() == null ? null
                : shareRepository.findByVacancyIdAndUniversityId(vacancyId, student.getUniversityId())
                        .filter(row -> row.getStatus() == OpportunityShare.Status.SHARED).orElse(null);
        if (share == null || !java.util.Objects.equals(actor.getUniversityId(), student.getUniversityId())
                || !eligibilityService.isEligible(vacancy, share, student)) {
            throw new NoSuchElementException("Opportunity not found.");
        }
        if (applicationRepository.findByVacancyIdAndStudentId(vacancyId, student.getId()).isPresent()) {
            throw new IllegalStateException("You have already applied to this vacancy.");
        }

        if (note != null && note.length() > 10000) {
            throw new IllegalArgumentException("The application statement must be 10,000 characters or fewer.");
        }
        List<String> questions = applicationQuestions(vacancy);
        List<String> submittedAnswers = answers == null ? List.of() : answers;
        if (submittedAnswers.size() != questions.size()
                || submittedAnswers.stream().anyMatch(answer -> answer == null || answer.isBlank() || answer.length() > 5000)) {
            throw new IllegalArgumentException("Answer every required application question (up to 5,000 characters each).");
        }
        List<ApplicationAnswerItem> answerItems = new java.util.ArrayList<>();
        for (int i = 0; i < questions.size(); i++) {
            answerItems.add(new ApplicationAnswerItem(questions.get(i), submittedAnswers.get(i).trim()));
        }
        List<String> required = requiredDocumentLabels(vacancy);
        List<String> supplied = labels == null ? List.of() : labels;
        List<MultipartFile> submittedFiles = files == null ? List.of() : files;
        if (supplied.size() != submittedFiles.size()) {
            throw new IllegalArgumentException("Each uploaded file must have one document label.");
        }
        Set<String> expected = new LinkedHashSet<>(required);
        Set<String> received = new LinkedHashSet<>();
        for (int i = 0; i < supplied.size(); i++) {
            String label = supplied.get(i) == null ? "" : supplied.get(i).trim();
            if (!expected.contains(label) || !received.add(label)) {
                throw new IllegalArgumentException("Uploaded document labels must match the advert checklist exactly once.");
            }
            MultipartFile file = submittedFiles.get(i);
            if (file == null || file.isEmpty() || file.getSize() > OpportunityAttachmentService.MAX_FILE_SIZE_BYTES) {
                throw new IllegalArgumentException("Each required document must be a non-empty file of 10 MB or less.");
            }
            validatePacketFile(file);
        }
        if (!received.containsAll(expected)) {
            throw new IllegalArgumentException("Upload every required document before submitting your application.");
        }

        Application application = new Application();
        application.setVacancyId(vacancy.getId());
        application.setCompanyId(vacancy.getCompanyId());
        application.setStudentId(student.getId());
        application.setNote(note == null || note.isBlank() ? null : note.trim());
        try {
            application.setAnswersJson(JSON.writeValueAsString(answerItems));
        } catch (tools.jackson.core.JacksonException ex) {
            throw new IllegalStateException("Could not save application answers.", ex);
        }
        Application saved = applicationRepository.save(application);

        List<String> storedFiles = new java.util.ArrayList<>();
        try {
            for (int i = 0; i < submittedFiles.size(); i++) {
                MultipartFile file = submittedFiles.get(i);
                String stored = fileStorageService.storeFile(file);
                storedFiles.add(stored);
                ApplicationDocument document = new ApplicationDocument();
                document.setApplicationId(saved.getId());
                document.setDocumentLabel(supplied.get(i).trim());
                document.setFileName(stored);
                document.setOriginalFileName(file.getOriginalFilename() == null ? "document" : file.getOriginalFilename());
                document.setContentType(file.getContentType() == null ? "application/octet-stream" : file.getContentType());
                document.setFileSize(file.getSize());
                documentRepository.save(document);
            }
            recordHistory(saved, null, Application.Status.SUBMITTED, actor, null);
        } catch (RuntimeException ex) {
            storedFiles.forEach(fileStorageService::deleteFile);
            throw ex;
        }

        try {
            notifyReviewer(saved, vacancy, student);
            auditLogService.log(actor.getUsername(), actor.getRole().name(), "APPLICATION_SUBMITTED", "Application",
                    "Application " + saved.getId() + " submitted for vacancy " + vacancy.getId(), null);
        } catch (RuntimeException ex) {
            storedFiles.forEach(fileStorageService::deleteFile);
            throw ex;
        }
        return toDto(saved, vacancy, student);
    }

    /** PC9: one transition, guarded by scope first, then the closed map. */
    public ApplicationDto transition(UserEntity actor, Long applicationId, Application.Status target) {
        return transition(actor, applicationId, target, null);
    }

    public ApplicationDto transition(UserEntity actor, Long applicationId, Application.Status target, String reason) {
        Application application = requireInScope(actor, applicationId);
        application = applicationRepository.findByIdForUpdate(applicationId)
                .orElseThrow(() -> new NoSuchElementException("Application not found."));
        // Every seat-affecting decision and new submission takes this same lock.
        // The lock is acquired before recounting ACCEPTED rows, making the check
        // and acceptance one serial operation per vacancy.
        Vacancy lockedVacancy = target == Application.Status.ACCEPTED
                ? vacancyRepository.findByIdForUpdate(application.getVacancyId())
                        .orElseThrow(() -> new NoSuchElementException("Opportunity not found."))
                : null;
        Application.Status current = application.getStatus();
        if (!ALLOWED.get(current).contains(target)) {
            // Illegal jump (including any move out of a terminal state) → 409.
            throw new IllegalStateException(
                    "An application in " + current + " cannot move to " + target + ".");
        }
        // Role split: the company side of the table (review / shortlist / accept
        // / reject) belongs to the company or an admin; the student's ONLY move
        // is withdrawing their own application. Without this a student could
        // "accept" themselves onto a company's shortlist.
        if (isStudent(actor)) {
            if (target != Application.Status.WITHDRAWN || !isStudentActingOnOwn(actor, application)) {
                throw new AccessDeniedException("Only the applicant can withdraw an application.");
            }
        } else if (target == Application.Status.WITHDRAWN) {
            throw new AccessDeniedException("Only the applicant can withdraw an application.");
        }
        if ((target == Application.Status.REJECTED) && (reason == null || reason.isBlank())) {
            throw new IllegalArgumentException("A reason is required when rejecting an application.");
        }
        if (reason != null && reason.length() > 4000) {
            throw new IllegalArgumentException("The decision note must be 4,000 characters or fewer.");
        }

        Vacancy vacancy = lockedVacancy != null ? lockedVacancy
                : vacancyRepository.findById(application.getVacancyId()).orElse(null);
        Student student = studentRepository.findById(application.getStudentId()).orElse(null);
        if (target == Application.Status.ACCEPTED && vacancy != null) {
            if (vacancy.getStatus() != Vacancy.Status.PUBLISHED) {
                throw new IllegalStateException("This opportunity is no longer open for acceptance.");
            }
            if (vacancy.getDeadline() != null && vacancy.getDeadline()
                    .isBefore(java.time.LocalDate.now(java.time.ZoneId.of("Africa/Kampala")))) {
                throw new IllegalStateException("The application deadline has passed.");
            }
            Integer capacity = vacancy.getSlots();
            long accepted = applicationRepository.countByVacancyIdAndStatus(
                    vacancy.getId(), Application.Status.ACCEPTED);
            if (capacity != null && accepted >= capacity) {
                throw new IllegalStateException("All advertised places have already been filled.");
            }
        }
        application.setStatus(target);
        Application saved = applicationRepository.save(application);
        recordHistory(saved, current, target, actor, reason);

        if (target == Application.Status.ACCEPTED && vacancy != null && student != null) {
            placementPipelineService.createFromAcceptedApplication(actor, saved, vacancy, student);
            Integer capacity = vacancy.getSlots();
            long accepted = applicationRepository.countByVacancyIdAndStatus(
                    vacancy.getId(), Application.Status.ACCEPTED);
            if (capacity != null && accepted >= capacity) {
                opportunityTransitionService.closeAfterCapacityReached(actor, vacancy);
            }
        }

        notifyApplicant(saved, target);
        auditLogService.log(actor.getUsername(), actor.getRole().name(), "APPLICATION_STATUS", "Application",
                "Application " + saved.getId() + ": " + current + " -> " + target, null);
        return toDto(saved, vacancy, student);
    }

    public List<ApplicationTimelineItem> timeline(UserEntity actor, Long applicationId) {
        Application application = requireInScope(actor, applicationId);
        return historyRepository.findByApplicationIdOrderByChangedAtAscIdAsc(application.getId()).stream()
                .map(row -> new ApplicationTimelineItem(row.getFromStatus(), row.getToStatus(), row.getActorRole(),
                        row.getReason(), row.getChangedAt()))
                .toList();
    }

    public ApplicationDocumentDownload downloadDocument(UserEntity actor, Long applicationId, Long documentId)
            throws java.net.MalformedURLException {
        Application application = requireInScope(actor, applicationId);
        ApplicationDocument document = documentRepository.findByIdAndApplicationId(documentId, application.getId())
                .orElseThrow(() -> new NoSuchElementException("Application document not found."));
        Path path = fileStorageService.loadFile(document.getFileName());
        if (!Files.isReadable(path)) throw new NoSuchElementException("Application document not found.");
        return new ApplicationDocumentDownload(document.getOriginalFileName(), document.getContentType(),
                new UrlResource(path.toUri()));
    }

    private void recordHistory(Application application, Application.Status from, Application.Status to,
            UserEntity actor, String reason) {
        ApplicationStatusHistory event = new ApplicationStatusHistory();
        event.setApplicationId(application.getId());
        event.setFromStatus(from == null ? null : from.name());
        event.setToStatus(to.name());
        event.setActorUserId(actor.getId());
        event.setActorRole(actor.getRole().name());
        event.setReason(reason == null || reason.isBlank() ? null : reason.trim());
        historyRepository.save(event);
    }

    private List<String> requiredDocumentLabels(Vacancy vacancy) {
        String legacyNotes = vacancy.getRequiredAttachments();
        String raw = vacancy.getApplicationRequiredDocuments();
        if ((raw == null || raw.isBlank()) && legacyNotes != null && !legacyNotes.isBlank()) {
            throw new IllegalStateException("This advert has unstructured document notes. Its publisher must configure the required document checklist before students can apply.");
        }
        if (raw == null || raw.isBlank()) return List.of();
        List<String> labels = java.util.Arrays.stream(raw.split("\\r?\\n"))
                .map(String::trim).filter(label -> !label.isEmpty()).toList();
        if (labels.size() > 20 || labels.stream().anyMatch(label -> label.length() > 200)
                || labels.stream().distinct().count() != labels.size()) {
            throw new IllegalStateException("The advert document checklist exceeds the supported limit.");
        }
        return labels;
    }

    private List<String> applicationQuestions(Vacancy vacancy) {
        String raw = vacancy.getApplicationQuestions();
        if (raw == null || raw.isBlank()) return List.of();
        List<String> prompts = java.util.Arrays.stream(raw.split("\\r?\\n"))
                .map(String::trim).filter(prompt -> !prompt.isEmpty()).toList();
        if (prompts.size() > 20 || prompts.stream().anyMatch(prompt -> prompt.length() > 1000)) {
            throw new IllegalStateException("The advert application questions exceed the supported limit.");
        }
        return prompts;
    }

    private void validatePacketFile(MultipartFile file) {
        String name = file.getOriginalFilename();
        if (name == null || name.isBlank()) throw new IllegalArgumentException("Every document needs a file name.");
        String lower = name.toLowerCase(java.util.Locale.ROOT);
        int dot = lower.lastIndexOf('.');
        String extension = dot < 0 ? "" : lower.substring(dot + 1);
        if (!Set.of("pdf", "doc", "docx", "png", "jpg", "jpeg", "txt").contains(extension)) {
            throw new IllegalArgumentException("Allowed application documents are PDF, DOC, DOCX, PNG, JPG, JPEG, and TXT.");
        }
        String type = file.getContentType();
        if (type == null || type.isBlank() || "application/octet-stream".equalsIgnoreCase(type)) return;
        Set<String> allowed = switch (extension) {
            case "pdf" -> Set.of("application/pdf");
            case "doc" -> Set.of("application/msword", "application/octet-stream");
            case "docx" -> Set.of("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip", "application/octet-stream");
            case "png" -> Set.of("image/png");
            case "jpg", "jpeg" -> Set.of("image/jpeg");
            case "txt" -> Set.of("text/plain");
            default -> Set.of();
        };
        if (!allowed.contains(type.toLowerCase(java.util.Locale.ROOT))) {
            throw new IllegalArgumentException("Application document content type does not match its extension.");
        }
    }

    /** Scoped applicant list: admin → all, company → own, student → own. */
    public List<ApplicationDto> listFor(UserEntity actor) {
        List<Application> rows = scopedRows(actor);
        return rows.stream().map(this::toDtoLazy).toList();
    }

    /** Rows for the caller's scope. Single source for list, funnel and detail. */
    private List<Application> scopedRows(UserEntity actor) {
        return switch (scopeOf(actor)) {
            case ADMIN -> applicationRepository.findAll();
            case COMPANY -> applicationRepository.findByCompanyId(requireCompanyId(actor));
            case SUPERVISOR -> actor.getUniversityId() == null
                    ? List.of()
                    : applicationRepository.findExternalApplicationsForUniversity(actor.getUniversityId());
            case STUDENT -> {
                Student student = studentRepository.findByUserId(actor.getId()).orElse(null);
                yield student == null ? List.of() : applicationRepository.findByStudentId(student.getId());
            }
        };
    }

    /** PC9: funnel for the caller's scope — zero-filled, reconciled to rows. */
    public ApplicationFunnelDto funnelFor(UserEntity actor) {
        List<Application> rows = scopedRows(actor);
        Map<Application.Status, Long> grouped = new EnumMap<>(Application.Status.class);
        for (Application row : rows) {
            grouped.merge(row.getStatus(), 1L, Long::sum);
        }
        return ApplicationFunnelDto.of(grouped, rows.size());
    }

    private enum Scope { ADMIN, COMPANY, SUPERVISOR, STUDENT }

    private Scope scopeOf(UserEntity actor) {
        if (Boolean.TRUE.equals(actor.getSuperAdmin()) || "ADMIN".equals(actor.getRole().name())) {
            return Scope.ADMIN;
        }
        if ("COMPANY".equals(actor.getRole().name())) {
            return Scope.COMPANY;
        }
        if ("SUPERVISOR".equals(actor.getRole().name())) {
            return Scope.SUPERVISOR;
        }
        return Scope.STUDENT;
    }

    private Long requireCompanyId(UserEntity actor) {
        if (actor.getCompanyId() == null) {
            // Same shape as PlacementPipelineService.createOffer → 409.
            throw new IllegalStateException("Your account is not linked to a company.");
        }
        return actor.getCompanyId();
    }

    /**
     * Scope-before-role, mirroring PC8a: an id outside the caller's scope is
     * 404 — never a 403 that would confirm the row exists (L7) and never a
     * body carrying the other tenant's PII.
     */
    private Application requireInScope(UserEntity actor, Long applicationId) {
        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new NoSuchElementException("Application not found."));
        if (Boolean.TRUE.equals(actor.getSuperAdmin()) || "ADMIN".equals(actor.getRole().name())) {
            return application;
        }
        if ("COMPANY".equals(actor.getRole().name())) {
            if (actor.getCompanyId() == null || !actor.getCompanyId().equals(application.getCompanyId())) {
                throw new NoSuchElementException("Application not found.");
            }
            return application;
        }
        if ("SUPERVISOR".equals(actor.getRole().name())) {
            Student applicant = studentRepository.findById(application.getStudentId()).orElse(null);
            if (application.getCompanyId() != null || applicant == null
                    || actor.getUniversityId() == null
                    || !actor.getUniversityId().equals(applicant.getUniversityId())) {
                throw new NoSuchElementException("Application not found.");
            }
            return application;
        }
        Student student = studentRepository.findByUserId(actor.getId()).orElse(null);
        if (student == null || !student.getId().equals(application.getStudentId())) {
            throw new NoSuchElementException("Application not found.");
        }
        return application;
    }

    private boolean isStudent(UserEntity actor) {
        return "STUDENT".equals(actor.getRole().name());
    }

    private boolean isStudentActingOnOwn(UserEntity actor, Application application) {
        return studentRepository.findByUserId(actor.getId())
                .map(s -> s.getId().equals(application.getStudentId()))
                .orElse(false);
    }

    private ApplicationDto toDtoLazy(Application application) {
        Vacancy vacancy = vacancyRepository.findById(application.getVacancyId()).orElse(null);
        Student student = studentRepository.findById(application.getStudentId()).orElse(null);
        return toDto(application, vacancy, student);
    }

    /**
     * The ONLY place applicant PII is packed — reached exclusively from scoped
     * lookups, so a row that never entered the caller's scope is never packed
     * for them.
     */
    private ApplicationDto toDto(Application application, Vacancy vacancy, Student student) {
        String email = student != null && student.getUserId() != null
                ? userRepository.findById(student.getUserId()).map(UserEntity::getEmail).orElse(null)
                : null;
        return new ApplicationDto(
                application.getId(),
                application.getVacancyId(),
                vacancy != null ? vacancy.getTitle() : null,
                application.getCompanyId(),
                application.getStudentId(),
                application.getStatus().name(),
                application.getCreatedAt(),
                student != null ? student.getFirstName() : null,
                student != null ? student.getLastName() : null,
                student != null ? student.getStudentNumber() : null,
                student != null ? student.getRegistrationNumber() : null,
                student != null ? student.getDegreeProgram() : null,
                email,
                application.getNote(),
                parseAnswers(application.getAnswersJson()),
                documentRepository.findByApplicationIdOrderByUploadedAtAscIdAsc(application.getId()).stream()
                        .map(ApplicationDocumentItem::from).toList());
    }

    private List<ApplicationAnswerItem> parseAnswers(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return JSON.readValue(json, new TypeReference<List<ApplicationAnswerItem>>() { });
        } catch (tools.jackson.core.JacksonException ex) {
            throw new IllegalStateException("Stored application answers could not be read.", ex);
        }
    }

    private void notifyReviewer(Application saved, Vacancy vacancy, Student student) {
        List<Long> recipients;
        String link;
        if (saved.getCompanyId() != null) {
            recipients = userRepository.findByCompanyId(saved.getCompanyId()).stream()
                    .filter(u -> "COMPANY".equals(u.getRole().name()))
                    .map(UserEntity::getId)
                    .toList();
            link = "/company/dashboard";
        } else {
            recipients = student.getUniversityId() == null ? List.of()
                    : userRepository.findByUniversityIdAndRole(student.getUniversityId(),
                            com.example.demo.auth.Role.SUPERVISOR).stream()
                            .map(UserEntity::getId)
                            .toList();
            link = "/university/opportunities";
        }
        String studentName = student.getFirstName() + " " + student.getLastName();
        String body = studentName + " applied for \"" + vacancyTitle(vacancy) + "\".";
        notificationService.notify(recipients, "APPLICATION_SUBMITTED", "New application received", body,
                link);
    }

    private void notifyApplicant(Application saved, Application.Status target) {
        Student student = studentRepository.findById(saved.getStudentId()).orElse(null);
        if (student == null || student.getUserId() == null) {
            return;
        }
        notificationService.notify(List.of(student.getUserId()), "APPLICATION_STATUS",
                "Application updated",
                "Your application is now " + target + ".",
                "/student/dashboard");
    }

    private String vacancyTitle(Vacancy vacancy) {
        return vacancy != null && vacancy.getTitle() != null ? vacancy.getTitle() : "a vacancy";
    }
}
