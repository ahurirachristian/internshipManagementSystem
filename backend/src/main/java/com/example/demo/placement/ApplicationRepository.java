package com.example.demo.placement;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

public interface ApplicationRepository extends JpaRepository<Application, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Application a where a.id = :id")
    Optional<Application> findByIdForUpdate(@Param("id") Long id);

    List<Application> findByCompanyId(Long companyId);

    List<Application> findByStudentId(Long studentId);

    Optional<Application> findByVacancyIdAndStudentId(Long vacancyId, Long studentId);

    /** Applications without a company account are reviewed inside the applicant's university. */
    @Query("select a from Application a, Student s "
            + "where s.id = a.studentId and s.universityId = :universityId and a.companyId is null")
    List<Application> findExternalApplicationsForUniversity(@Param("universityId") Long universityId);

    /**
     * S6.4: the feed's zero-filled {@code applicationCount} — one count per
     * advert the viewer is looking at, so the card badge never has to
     * interpolate from a partial list (§2.6).
     */
    long countByVacancyId(Long vacancyId);

    long countByVacancyIdAndStatus(Long vacancyId, Application.Status status);

    /**
     * PC9: the funnel is counted in memory from exactly the rows
     * {@code findByCompanyId} / {@code findByStudentId} return — the same scope
     * as the list endpoint — so the chart can never disagree with the table
     * beside it. A grouped {@code @Query} would only be faster on very large
     * scopes; correctness of the reconciliation is the requirement here.
     */
}
