package com.example.demo.placement;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.ArrayList;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.core.io.Resource;

import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;

/**
 * PC9 (D3, part 2): vacancy applications.
 *
 * <p>Endpoints:
 * <ul>
 *   <li>{@code POST /api/applications} — a student applies to a vacancy.</li>
 *   <li>{@code GET /api/applications} — the applicant list, scoped by the
 *       caller (admin → all, company → own, student → own).</li>
 *   <li>{@code GET /api/applications/funnel} — zero-filled funnel counts for
 *       the same scope (PC12's company chart reads this).</li>
 *   <li>{@code POST /api/applications/{id}/transition} — one lifecycle move;
 *       scope first (404 outside it), then the closed transition map (409).</li>
 * </ul>
 *
 * <p>University supervisors see only applications for company-less adverts
 * from their own university. Company adverts remain in the company/admin scope;
 * industrial supervisors never receive applicant PII.
 */
@RestController
@RequestMapping("/api/applications")
@PreAuthorize("hasAnyAuthority('ADMIN', 'COMPANY', 'SUPERVISOR', 'STUDENT')")
public class ApplicationController {

    private final ApplicationService applicationService;
    private final UserRepository userRepository;

    public ApplicationController(ApplicationService applicationService, UserRepository userRepository) {
        this.applicationService = applicationService;
        this.userRepository = userRepository;
    }

    /** PC9: a student applies — body carries the vacancy id and an optional note. */
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('STUDENT')")
    public ResponseEntity<?> apply(@RequestBody Map<String, Object> body, Principal principal) {
        UserEntity actor = requireActor(principal);
        Object vacancyId = body.get("vacancyId");
        if (vacancyId == null || vacancyId.toString().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A vacancy is required."));
        }
        long id;
        try {
            id = Long.parseLong(vacancyId.toString().trim());
        } catch (NumberFormatException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown vacancy: " + vacancyId));
        }
        String note = body.get("note") == null ? null : body.get("note").toString();
        List<String> answers = body.get("answers") instanceof List<?> values
                ? values.stream().map(value -> value == null ? "" : value.toString()).toList()
                : List.of();
        ApplicationDto created = applicationService.apply(actor, id, note, answers, List.of(), List.of());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    /** Multipart packet submission; document labels must match advert requirements. */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('STUDENT')")
    public ResponseEntity<?> applyPacket(@RequestParam("vacancyId") long vacancyId,
            @RequestParam(value = "note", required = false) String note,
            @RequestParam(value = "answers", required = false) ArrayList<String> answers,
            @RequestParam(value = "documentLabels", required = false) ArrayList<String> labels,
            @RequestPart(value = "documents", required = false) ArrayList<MultipartFile> files,
            Principal principal) {
        ApplicationDto created = applicationService.apply(requireActor(principal), vacancyId, note,
                answers == null ? List.of() : answers, labels == null ? List.of() : labels,
                files == null ? List.of() : files);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    /** Scoped applicant list — the same scope as the funnel. */
    @GetMapping
    public List<ApplicationDto> list(Principal principal) {
        return applicationService.listFor(requireActor(principal));
    }

    /**
     * PC9: funnel counts for the caller's scope. The literal path wins over
     * /{id} in Spring's pattern ranking (same as /api/placements/timeline).
     */
    @GetMapping("/funnel")
    public ApplicationFunnelDto funnel(Principal principal) {
        return applicationService.funnelFor(requireActor(principal));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApplicationDto> detail(@PathVariable Long id, Principal principal) {
        UserEntity actor = requireActor(principal);
        // Scoped lookup: an id outside the caller's scope is simply absent.
        return applicationService.listFor(actor).stream()
                .filter(row -> row.id().equals(id))
                .findFirst()
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/timeline")
    public List<ApplicationTimelineItem> timeline(@PathVariable Long id, Principal principal) {
        return applicationService.timeline(requireActor(principal), id);
    }

    @GetMapping("/{id}/documents/{documentId}/download")
    public ResponseEntity<Resource> downloadDocument(@PathVariable Long id, @PathVariable Long documentId,
            Principal principal) throws java.net.MalformedURLException {
        ApplicationDocumentDownload download = applicationService.downloadDocument(requireActor(principal), id, documentId);
        return ResponseEntity.ok()
                .contentType(parseContentType(download.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        org.springframework.http.ContentDisposition.attachment()
                                .filename(download.originalFileName(), java.nio.charset.StandardCharsets.UTF_8).build().toString())
                .body(download.resource());
    }

    /**
     * PC9: one lifecycle transition. Scope is enforced inside the service
     * (404 for a row outside it — L7, no probing oracle); the closed map
     * rejects illegal jumps with 409 — both via GlobalExceptionHandler.
     */
    @PostMapping("/{id}/transition")
    public ResponseEntity<?> transition(@PathVariable Long id, @RequestBody Map<String, String> body,
            Principal principal) {
        UserEntity actor = requireActor(principal);
        String target = body.get("status");
        if (target == null || target.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A target status is required."));
        }
        Application.Status status;
        try {
            status = Application.Status.valueOf(target.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown status: " + target));
        }
        // Scope (404) and the closed transition map (409) are enforced in the
        // service and mapped by GlobalExceptionHandler.
        return ResponseEntity.ok(applicationService.transition(actor, id, status, body.get("reason")));
    }

    private MediaType parseContentType(String value) {
        try { return MediaType.parseMediaType(value); }
        catch (RuntimeException ex) { return MediaType.APPLICATION_OCTET_STREAM; }
    }

    private UserEntity requireActor(Principal principal) {
        if (principal == null) {
            throw new AccessDeniedException("Authentication required.");
        }
        return userRepository.findByUsername(principal.getName())
                .orElseThrow(() -> new AccessDeniedException("Authentication required."));
    }
}
