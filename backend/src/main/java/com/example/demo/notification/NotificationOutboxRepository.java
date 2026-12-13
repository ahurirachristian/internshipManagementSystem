package com.example.demo.notification;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Query;

public interface NotificationOutboxRepository extends JpaRepository<NotificationOutboxDelivery, Long> {
    List<NotificationOutboxDelivery> findByRecipientUserIdIn(List<Long> recipientIds);
    List<NotificationOutboxDelivery> findByStatusInAndNextAttemptAtLessThanEqualOrderByIdAsc(
            List<String> statuses, LocalDateTime now, Pageable pageable);
    long countByStatus(String status);
    long countByEventKeyAndStatus(String eventKey, String status);
    Page<NotificationOutboxDelivery> findByStatusOrderByIdDesc(String status, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from NotificationOutboxDelivery d where d.id = :id")
    java.util.Optional<NotificationOutboxDelivery> lockById(@Param("id") Long id);
}
