package com.example.demo.placement;

import java.security.Principal;
import java.util.List;

import jakarta.validation.Valid;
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

import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;

@RestController
@RequestMapping("/api/opportunity-referrals")
public class OpportunityReferralController {
    private final OpportunityReferralService service;
    private final UserRepository users;

    public OpportunityReferralController(OpportunityReferralService service, UserRepository users) {
        this.service = service;
        this.users = users;
    }

    @PostMapping
    @PreAuthorize("hasAuthority('STUDENT')")
    public ResponseEntity<OpportunityReferral> submit(@Valid @RequestBody OpportunityReferralCreateRequest request,
            Principal principal) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.submit(actor(principal), request));
    }

    @GetMapping("/mine")
    @PreAuthorize("hasAuthority('STUDENT')")
    public List<OpportunityReferral> mine(Principal principal) { return service.mine(actor(principal)); }

    @GetMapping("/queue")
    @PreAuthorize("hasAuthority('SUPERVISOR')")
    public List<OpportunityReferral> queue(Principal principal) { return service.queue(actor(principal)); }

    @PostMapping("/{id}/review")
    @PreAuthorize("hasAuthority('SUPERVISOR')")
    public OpportunityReferral review(@PathVariable Long id,
            @Valid @RequestBody OpportunityReferralReviewRequest request, Principal principal) {
        return service.review(actor(principal), id, request);
    }

    private UserEntity actor(Principal principal) {
        return principal == null ? null : users.findByUsername(principal.getName())
                .orElseThrow(() -> new AccessDeniedException("A known signed-in account is required."));
    }
}
