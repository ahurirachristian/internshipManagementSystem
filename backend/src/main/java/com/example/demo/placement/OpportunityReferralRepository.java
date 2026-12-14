package com.example.demo.placement;

import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OpportunityReferralRepository extends JpaRepository<OpportunityReferral, Long> {
    List<OpportunityReferral> findByStudentIdOrderBySubmittedAtDesc(Long studentId);
    List<OpportunityReferral> findByUniversityIdAndStatusOrderBySubmittedAtAsc(
            Long universityId, OpportunityReferral.Status status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from OpportunityReferral r where r.id = :id")
    Optional<OpportunityReferral> findByIdForUpdate(@Param("id") Long id);
}
