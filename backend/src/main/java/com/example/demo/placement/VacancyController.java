package com.example.demo.placement;

import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;

/**
 * Legacy read compatibility for vacancies. All advert writes must use
 * {@link OpportunityController}, which enforces provenance, moderation,
 * lifecycle transitions, and audit history.
 */
@RestController
@RequestMapping("/api/vacancies")
public class VacancyController {

    private final VacancyService vacancyService;
    private final UserRepository userRepository;
    public VacancyController(VacancyService vacancyService, UserRepository userRepository) {
        this.vacancyService = vacancyService;
        this.userRepository = userRepository;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('ADMIN')")
    public List<Vacancy> getAllVacancies(Principal principal) {
        requireSuperAdmin(currentUser(principal));
        return vacancyService.findAll();
    }

    @GetMapping("/company/{companyId}")
    @PreAuthorize("hasAnyAuthority('ADMIN', 'COMPANY')")
    public List<Vacancy> getVacanciesByCompany(@PathVariable Long companyId, Principal principal) {
        UserEntity actor = currentUser(principal);
        if (actor != null && Boolean.TRUE.equals(actor.getSuperAdmin())) {
            return vacancyService.findByCompanyId(companyId);
        }
        if (actor == null || !isCompany(actor)) {
            throw new AccessDeniedException("Only the owning company can read its vacancies.");
        }
        requireCompanyLinked(actor);
        if (!actor.getCompanyId().equals(companyId)) {
            throw new AccessDeniedException("You can only read your own company's vacancies.");
        }
        return vacancyService.findByCompanyId(companyId);
    }

    /** Retired by S7.4: callers use the audience-scoped opportunity endpoints. */
    @GetMapping("/status")
    public ResponseEntity<Void> retiredStatusRead() {
        return ResponseEntity.notFound().build();
    }

    @GetMapping("/{id:[0-9]+}")
    @PreAuthorize("hasAuthority('ADMIN')")
    public ResponseEntity<Vacancy> getVacancyById(@PathVariable Long id, Principal principal) {
        requireSuperAdmin(currentUser(principal));
        return vacancyService.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @PreAuthorize("hasAnyAuthority('ADMIN', 'SUPERVISOR', 'INDUSTRIAL_SUPERVISOR', 'COMPANY')")
    public ResponseEntity<Void> retiredCreate() {
        return ResponseEntity.status(HttpStatus.GONE).build();
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('ADMIN', 'SUPERVISOR', 'INDUSTRIAL_SUPERVISOR', 'COMPANY')")
    public ResponseEntity<Void> retiredUpdate(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.GONE).build();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('ADMIN', 'SUPERVISOR', 'INDUSTRIAL_SUPERVISOR', 'COMPANY')")
    public ResponseEntity<Void> retiredDelete(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.GONE).build();
    }

    private void requireSuperAdmin(UserEntity actor) {
        if (actor == null || !Boolean.TRUE.equals(actor.getSuperAdmin())) {
            throw new AccessDeniedException("Only a super admin can read the legacy vacancy endpoints.");
        }
    }

    private boolean isCompany(UserEntity actor) {
        return "COMPANY".equals(actor.getRole().name());
    }

    private void requireCompanyLinked(UserEntity actor) {
        if (actor.getCompanyId() == null) {
            throw new AccessDeniedException("Your account is not linked to a company.");
        }
    }

    private UserEntity currentUser(Principal principal) {
        if (principal == null) {
            return null;
        }
        return userRepository.findByUsername(principal.getName()).orElse(null);
    }
}
