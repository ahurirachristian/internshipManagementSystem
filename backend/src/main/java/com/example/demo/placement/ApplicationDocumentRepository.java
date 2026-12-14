package com.example.demo.placement;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ApplicationDocumentRepository extends JpaRepository<ApplicationDocument, Long> {
    List<ApplicationDocument> findByApplicationIdOrderByUploadedAtAscIdAsc(Long applicationId);
    Optional<ApplicationDocument> findByIdAndApplicationId(Long id, Long applicationId);
}
