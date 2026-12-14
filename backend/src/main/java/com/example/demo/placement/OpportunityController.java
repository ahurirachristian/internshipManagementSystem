package com.example.demo.placement;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import jakarta.validation.Valid;

import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;

/**
 * S3.1/S3.3 (opportunity plan §6.1): the opportunity surface —
 * {@code POST /api/opportunities}, gated to the three personas the brief lets
 * put an advert into the system ({@code COMPANY}, {@code SUPERVISOR},
 * {@code ADMIN}), {@code GET /mine} for the two personas that have
 * "their own" to read ({@code COMPANY}, {@code SUPERVISOR}), and
 * {@code GET /inbox} for the one persona that judges everyone's submissions
 * (S4.1: the {@code super_admin} flag, not the {@code ADMIN} role). Students, field
 * supervisors and admins are refused at the door with a 403 before any tenancy
 * question is asked.
 *
 * <p>The controller does one thing beyond routing: it resolves the <b>session</b>
 * user as the only identity the service trusts. No origin, company or
 * university ever arrives over the wire [H5][H8]. A principal with no database
 * row cannot be placed in any tenancy at all, so it is denied rather than
 * defaulted — an unattributable submission is exactly what an audit trail must
 * not contain.
 */
@RestController
@RequestMapping("/api/opportunities")
public class OpportunityController {

    private final OpportunityService opportunityService;
    private final OpportunityTransitionService opportunityTransitionService;
    private final OpportunityAttachmentService opportunityAttachmentService;
    private final OpportunityStatusHistoryRepository historyRepository;
    private final OpportunityAudienceResolver audienceResolver;
    private final UserRepository userRepository;

    public OpportunityController(OpportunityService opportunityService,
            OpportunityTransitionService opportunityTransitionService,
            OpportunityAttachmentService opportunityAttachmentService,
            OpportunityStatusHistoryRepository historyRepository,
            OpportunityAudienceResolver audienceResolver, UserRepository userRepository) {
        this.opportunityService = opportunityService;
        this.opportunityTransitionService = opportunityTransitionService;
        this.opportunityAttachmentService = opportunityAttachmentService;
        this.historyRepository = historyRepository;
        this.audienceResolver = audienceResolver;
        this.userRepository = userRepository;
    }

    /** S8.2: return only the audit rows the viewer's existing advert audience permits. */
    @GetMapping("/{id}/history")
    @PreAuthorize("hasAnyAuthority('ADMIN', 'COMPANY', 'SUPERVISOR', 'STUDENT', 'INDUSTRIAL_SUPERVISOR')")
    public List<OpportunityStatusHistory> history(@PathVariable Long id, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("An opportunity history read must come from a known session.");
        }
        Vacancy advert = audienceResolver.requireVisible(actor, id);
        boolean superAdmin = Boolean.TRUE.equals(actor.getSuperAdmin());
        if ("ADMIN".equals(actor.getRole().name()) && !superAdmin) {
            throw new AccessDeniedException("Only a super admin can read opportunity history.");
        }
        Long universityId = actor.getUniversityId();
        return historyRepository.findByVacancyIdOrderByChangedAtAsc(advert.getId()).stream()
                .filter(row -> superAdmin
                        || row.getUniversityId() == null
                        || (universityId != null && Objects.equals(row.getUniversityId(), universityId)))
                .toList();
    }

    @PostMapping
    @PreAuthorize("hasAnyAuthority('COMPANY', 'SUPERVISOR', 'ADMIN')")
    public ResponseEntity<Vacancy> create(@Valid @RequestBody OpportunityCreateRequest request,
            Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A submission must come from a known session.");
        }
        Vacancy saved = opportunityService.create(actor, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    /** Published content edits are re-verified before the student feed shows the advert again. */
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('ADMIN', 'COMPANY', 'SUPERVISOR')")
    public ResponseEntity<Vacancy> update(@PathVariable Long id,
            @Valid @RequestBody OpportunityCreateRequest request, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("An opportunity update must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.update(actor, id, request));
    }

    /**
     * S3.3: my submissions — the company's own adverts, the supervisor's own
     * proposals. Students, field supervisors and admins are refused at the door;
     * what's inside is scoped by the session, so a rival's rows never leave the
     * server for the wrong caller [H1].
     */
    @GetMapping("/mine")
    @PreAuthorize("hasAnyAuthority('COMPANY', 'SUPERVISOR')")
    public ResponseEntity<List<Vacancy>> mySubmissions(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A submission list must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listMine(actor));
    }

    /** R5 university-owned adverts only; tenancy is resolved from the session. */
    @GetMapping("/university/mine")
    @PreAuthorize("hasAuthority('SUPERVISOR')")
    public ResponseEntity<List<Vacancy>> universityAdverts(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A university advert list must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listUniversityAdverts(actor));
    }

    @GetMapping("/managed")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<List<Vacancy>> managedBySuperAdmin(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A managed advert list must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listSuperAdminAdverts(actor));
    }

    /** Super-admin publication ledger across opportunities and recipient universities. */
    @GetMapping("/distribution")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<List<OpportunityDistributionRow>> distribution(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A distribution list must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listOpportunityDistribution(actor));
    }

    /**
     * S4.1: the moderation inbox — super-admin only. {@code STUDENT},
     * {@code SUPERVISOR} and {@code COMPANY} are refused by the authority gate
     * before any query runs, which is R1 in one line: a student cannot see a
     * company's submission, not even its existence. A plain {@code ADMIN}
     * passes this gate and is then refused by the service for lacking the
     * {@code super_admin} flag [H6].
     */
    @GetMapping("/inbox")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<List<Vacancy>> inbox(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A moderation inbox must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listInbox(actor));
    }

    /**
     * S4.2: one verb, one closed map — {@code POST /{id}/transition}. The door
     * admits the three personas that can move an advert at all (the moderator
     * verifying it, the originator pulling it); students and field supervisors
     * are refused before any id exists. Everything past the door is the
     * engine's: scope 404, role 403 [H6], legality 409, and for a
     * verify/reject verdict a required {@code verificationNote} (400 when
     * missing — D7). Both spellings of the note key are accepted so the
     * plan's {@code verification_note} and the API's camelCase agree.
     */
    @PostMapping("/{id}/transition")
    @PreAuthorize("hasAnyAuthority('ADMIN', 'COMPANY', 'SUPERVISOR')")
    public ResponseEntity<?> transition(@PathVariable Long id, @RequestBody Map<String, String> body,
            Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A transition must come from a known session.");
        }
        String target = body.get("status");
        if (target == null || target.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A target status is required."));
        }
        Vacancy.Status status;
        try {
            status = Vacancy.Status.parse(target.trim());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown status: " + target));
        }
        String note = status == Vacancy.Status.CLOSED && body.get("closureReason") != null
                ? body.get("closureReason")
                : body.get("verificationNote") != null ? body.get("verificationNote")
                        : body.get("verification_note");
        return ResponseEntity.ok(opportunityTransitionService.transitionAdvert(actor, id, status, note));
    }

    /**
     * S5.1 (plan §6.2): {@code POST /{id}/offers} — the super-admin broadcast
     * (R3). The authority gate narrows to {@code ADMIN} the same way the inbox
     * does; the {@code super_admin} flag check then refuses a plain admin [H6].
     * The path id is the advert, the body only ever carries the target
     * universities and an optional note — nothing that could claim an origin, a
     * status or an offerer (L15: recipients are looked up server-side).
     */
    @PostMapping("/{id}/offers")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<?> offer(@PathVariable Long id,
            @RequestBody OpportunityOfferCreateRequest request, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("An offer must come from a known session.");
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(opportunityService.offerToUniversities(actor, id, request));
    }

    /**
     * S5.2 (plan §6.3): {@code GET /offers} — a university's own offers, with
     * {@code universityId} forced from the session inside the service. The door
     * admits supervisors and admins; a student or company is refused before any
     * row exists, and an admin whose account has no university is refused by
     * the service rather than shown everyone's offers.
     */
    @GetMapping("/offers")
    @PreAuthorize("hasAnyAuthority('SUPERVISOR', 'ADMIN')")
    public ResponseEntity<List<OpportunityOffer>> myOffers(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("An offer list must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listOffers(actor));
    }

    /**
     * S5.2: {@code POST /{id}/offers/{offerId}/respond} — the university answers
     * an offer ({@code ACCEPTED} or {@code DECLINED}, plus an optional note).
     * Only the {@code SUPERVISOR} role passes this gate, so even a super admin
     * is refused (§6.3 — the university is the one answering, D2). The decision
     * is parsed here like S4.2 parses the target status: a missing or unknown
     * value is a 400 carrying the endpoint's own message, never a 500.
     */
    @PostMapping("/{id}/offers/{offerId}/respond")
    @PreAuthorize("hasAuthority('SUPERVISOR')")
    public ResponseEntity<?> respond(@PathVariable Long id, @PathVariable Long offerId,
            @RequestBody Map<String, String> body, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A response must come from a known session.");
        }
        String decision = body.get("decision");
        if (decision == null || decision.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A decision is required."));
        }
        OpportunityOffer.Status target;
        try {
            target = OpportunityOffer.Status.valueOf(decision.trim().toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown decision: " + decision));
        }
        if (target != OpportunityOffer.Status.ACCEPTED
                && target != OpportunityOffer.Status.DECLINED) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "A decision must be ACCEPTED or DECLINED."));
        }
        String note = body.get("note");
        return ResponseEntity.ok(
                opportunityTransitionService.respondToOffer(actor, id, offerId, target, note));
    }

    /**
     * S6.2 (plan §6.3): {@code GET /submissions} — the R6 review queue for the
     * session's university. Same door as {@code /offers}: supervisors and admins
     * in, students and companies refused before any row exists, and the
     * university itself forced inside the service [H7].
     */
    @GetMapping("/submissions")
    @PreAuthorize("hasAnyAuthority('SUPERVISOR', 'ADMIN')")
    public ResponseEntity<List<OpportunitySubmission>> submissionQueue(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A submission queue must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listSubmissions(actor));
    }

    /**
     * S6.2: {@code POST /{id}/submissions/{submissionId}/respond} — the university
     * approves or rejects an R6 proposal (D2: its own pipeline, so {@code SUPERVISOR}
     * only and a super admin is refused too). The verb is parsed at the door like
     * the other two responders: missing, unknown or non-reviewable values are a
     * 400 with this endpoint's own message.
     */
    @PostMapping("/{id}/submissions/{submissionId}/respond")
    @PreAuthorize("hasAuthority('SUPERVISOR')")
    public ResponseEntity<?> review(@PathVariable Long id, @PathVariable Long submissionId,
            @RequestBody Map<String, String> body, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A review must come from a known session.");
        }
        String decision = body.get("decision");
        if (decision == null || decision.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A decision is required."));
        }
        OpportunitySubmission.Status target;
        try {
            target = OpportunitySubmission.Status
                    .valueOf(decision.trim().toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown decision: " + decision));
        }
        if (target != OpportunitySubmission.Status.APPROVED
                && target != OpportunitySubmission.Status.REJECTED) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "A decision must be APPROVED or REJECTED."));
        }
        String note = body.get("note");
        return ResponseEntity.ok(opportunityTransitionService.transitionSubmission(
                actor, id, submissionId, target, note));
    }

    /**
     * S6.3 (plan §6.3): {@code POST /{id}/share} — the university puts an
     * advert in front of its own students (R4/R5/R6). The door is
     * {@code SUPERVISOR}-only (D2 — even a super admin is refused, like the
     * other relay answers), and everything past it is the engine's: scope 404
     * [H9], state 409, targeting 400 [H7][§5.8].
     */
    @PostMapping("/{id}/share")
    @PreAuthorize("hasAuthority('SUPERVISOR')")
    public ResponseEntity<OpportunityShare> share(@PathVariable Long id,
            @RequestBody OpportunityShareCreateRequest request, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A share must come from a known session.");
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(opportunityTransitionService.shareWithStudents(actor, id, request));
    }

    /**
     * S6.3: {@code GET /shared} — what my university has shared, newest first.
     * Same door and the same in-service tenancy as {@code /offers}: supervisors
     * and admins read, but the university is forced from the session [H7], so
     * the list is never a request parameter.
     */
    @GetMapping("/shared")
    @PreAuthorize("hasAnyAuthority('SUPERVISOR', 'ADMIN')")
    public ResponseEntity<List<OpportunityShare>> shared(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A share list must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listShares(actor));
    }

    /**
     * S6.6 (plan §6.3): {@code POST /{id}/share/close} — the university
     * withdraws its share and the advert leaves the student feed at once [H4].
     * The door is {@code SUPERVISOR} only (D2 — even a super admin is refused,
     * exactly like the share itself); past it the service resolves the row from
     * the path's advert + the session's university [H9], so no share id ever
     * travels over the wire: no share here → 404, a second close → 409
     * (CLOSED is terminal), and every matching student receives §9's
     * {@code OPPORTUNITY_WITHDRAWN} through the chunked fan-out [H11].
     */
    @PostMapping("/{id}/share/close")
    @PreAuthorize("hasAuthority('SUPERVISOR')")
    public ResponseEntity<OpportunityShare> closeShare(@PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A close must come from a known session.");
        }
        return ResponseEntity.ok(opportunityTransitionService.closeShare(actor, id,
                body == null ? null : body.get("reason")));
    }

    /**
     * S6.4 (plan §6.4): {@code GET /api/opportunities} — the student feed (R7).
     * The mirror image of every other door on this controller: {@code STUDENT}
     * alone passes, so the relay personas can never read the audience view
     * either. What's inside is the service's four predicates — my university's
     * live share, a published advert, a deadline still ahead, targeting that
     * matches this student [H2][H4] — with the university forced from the
     * session [H7].
     */
    @GetMapping
    @PreAuthorize("hasAuthority('STUDENT')")
    public ResponseEntity<List<OpportunityFeedItem>> feed(Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A feed must come from a known session.");
        }
        return ResponseEntity.ok(opportunityService.listFeed(actor));
    }

    /**
     * Phase 6: {@code GET /api/opportunities/{id}} returns safe advert details
     * to an eligible student or a supervisor linked to the advert's university.
     * Student reads require a live share and matching eligibility; university
     * reads use the resolver's tenancy link. Out-of-scope ids return 404.
     */
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('STUDENT', 'SUPERVISOR')")
    public ResponseEntity<OpportunityDetail> feedItem(@PathVariable Long id, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("An opportunity must come from a known session.");
        }
        return ResponseEntity.ok("SUPERVISOR".equals(actor.getRole().name())
                ? opportunityService.universityDetail(actor, id)
                : opportunityService.feedItem(actor, id));
    }

    // --- S6.7 (plan §6.6): attachments ---------------------------------

    /**
     * S6.7 (plan §6.6): {@code POST /{id}/attachments} — attach a file to an
     * advert. The door admits the personas that can be an advertising side or
     * the moderator (students are refused before any id exists); past it the
     * service proves the claim — super admin, owning company, or offering
     * university — and forces {@code universityId} from the session [H7], so a
     * supervisor's file lands scoped to their own students no matter what the
     * multipart form carries. Targeting follows §5.8, and a blob whose row
     * fails to persist is deleted again [H14].
     */
    @PostMapping("/{id}/attachments")
    @PreAuthorize("hasAnyAuthority('ADMIN', 'COMPANY', 'INDUSTRIAL_SUPERVISOR', 'SUPERVISOR')")
    public ResponseEntity<OpportunityAttachmentItem> uploadAttachment(@PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "targetProgrammeIds", required = false) String targetProgrammeIds,
            @RequestParam(value = "targetYearOfStudy", required = false) String targetYearOfStudy,
            Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("An attachment must come from a known session.");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(opportunityAttachmentService
                .upload(actor, id, file, targetProgrammeIds, targetYearOfStudy));
    }

    /**
     * S6.7: {@code GET /{id}/attachments} — metadata only, never
     * {@code fileName}/{@code storagePath} [H14]. The door admits every
     * audience the resolver can answer for; what each caller actually gets is
     * decided inside: the advertising side sees all rows, a student only their
     * own university's files that clear both the share's and the file's
     * targeting, and anyone outside the advert's audience is 404 [H3].
     */
    @GetMapping("/{id}/attachments")
    @PreAuthorize("hasAnyAuthority('STUDENT', 'SUPERVISOR', 'INDUSTRIAL_SUPERVISOR', 'ADMIN', 'COMPANY')")
    public ResponseEntity<List<OpportunityAttachmentItem>> listAttachments(@PathVariable Long id,
            Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("An attachment list must come from a known session.");
        }
        return ResponseEntity.ok(opportunityAttachmentService.list(actor, id));
    }

    /**
     * S6.7 (plan §6.6): {@code GET /{attachmentId}/download} — the bytes, under
     * the same resolver as the listing: 404 for anyone the file does not
     * address (out of the advert's audience, another university's row, a student
     * outside either targeting layer), a traversal-shaped {@code fileName} is
     * refused by the storage root's own guard [H14], and the download name is
     * {@code original_file_name} — the on-disk UUID never appears in the
     * response.
     */
    @GetMapping("/{attachmentId}/download")
    @PreAuthorize("hasAnyAuthority('STUDENT', 'SUPERVISOR', 'INDUSTRIAL_SUPERVISOR', 'ADMIN', 'COMPANY')")
    public ResponseEntity<Resource> downloadAttachment(@PathVariable Long attachmentId,
            Principal principal) throws java.io.IOException {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A download must come from a known session.");
        }
        OpportunityAttachmentDownload download = opportunityAttachmentService.download(actor,
                attachmentId);
        MediaType type;
        try {
            type = MediaType.parseMediaType(download.contentType());
        } catch (RuntimeException ex) {
            type = MediaType.APPLICATION_OCTET_STREAM;
        }
        return ResponseEntity.ok()
                .contentType(type)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + sanitizeForHeader(download.originalFileName()) + "\"")
                .body(download.resource());
    }

    /**
     * S6.7: {@code DELETE /{id}/attachments/{attachmentId}} — row and blob
     * together. The path's advert id anchors the attachment (a replayed id is
     * 404, the S5.2/S6.2 shape), then the resolver and the per-file layers, and
     * only then the role question: uploader, advertising side, or super admin —
     * a student is refused at the door, a plain admin by the service.
     */
    @DeleteMapping("/{id}/attachments/{attachmentId}")
    @PreAuthorize("hasAnyAuthority('ADMIN', 'COMPANY', 'INDUSTRIAL_SUPERVISOR', 'SUPERVISOR')")
    public ResponseEntity<Void> deleteAttachment(@PathVariable Long id,
            @PathVariable Long attachmentId, Principal principal) {
        UserEntity actor = principal == null ? null
                : userRepository.findByUsername(principal.getName()).orElse(null);
        if (actor == null) {
            throw new AccessDeniedException("A delete must come from a known session.");
        }
        opportunityAttachmentService.delete(actor, id, attachmentId);
        return ResponseEntity.noContent().build();
    }

    /** Strip CR/LF and quotes so a filename cannot inject extra headers (as FileController does). */
    private static String sanitizeForHeader(String name) {
        if (name == null || name.isBlank()) {
            return "download";
        }
        return name.replaceAll("[\\r\\n\"]", "_");
    }
}
