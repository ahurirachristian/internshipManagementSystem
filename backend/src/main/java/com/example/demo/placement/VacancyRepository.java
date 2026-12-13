package com.example.demo.placement;

import java.util.List;
import java.util.Optional;
import java.time.LocalDate;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VacancyRepository extends JpaRepository<Vacancy, Long> {
    /** Serialize application submission, acceptance and closure on the advert row. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from Vacancy v where v.id = :id")
    Optional<Vacancy> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from Vacancy v where v.status = :status and v.deadline < :today")
    List<Vacancy> findExpiredPublishedForUpdate(@Param("status") Vacancy.Status status,
            @Param("today") LocalDate today);

    List<Vacancy> findByCompanyId(Long companyId);

    /**
     * Takes the enum, not a String, so a caller cannot filter on a state that does not
     * exist. The column stores {@link Vacancy.Status#PUBLISHED} — the legacy
     * {@code "OPEN"} rows were rewritten by the S1.6 migration — so the only spelling
     * of "open" that matches is the enum constant.
     */
    List<Vacancy> findByStatus(Vacancy.Status status);

    List<Vacancy> findByCompanyIdAndStatus(Long companyId, Vacancy.Status status);

    /**
     * S4.1: the moderation inbox — everything still waiting for a verdict. Both
     * halves of the predicate matter: an advert that was verified without review
     * (the super admin's own sourced posts) is not in anyone's queue, and a
     * rejected or published row has already left it.
     */
    List<Vacancy> findByStatusAndVerificationStatus(Vacancy.Status status,
            Vacancy.VerificationStatus verificationStatus);
}
