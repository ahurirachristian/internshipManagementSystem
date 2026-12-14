package com.example.demo.notification;

import java.util.List;
import java.time.LocalDateTime;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * P0: recipients come only from server-side lookups — never from client input
 * (loophole L15). Every mutating operation is audited.
 */
@Service
public class NotificationService {

    private static final Logger logger = LoggerFactory.getLogger(NotificationService.class);

    public static final int PAGE_SIZE = 20;

    /**
     * S6.5 [H11]: how many recipient rows one transaction may hold. A
     * university roster runs to thousands, and a single transaction carrying
     * every insert would be the one unbounded write the plan refuses to ship.
     */
    public static final int FANOUT_CHUNK_SIZE = 1000;

    /** Backward-compatible constant; default fanout is no longer capped. */
    @Deprecated
    public static final int FANOUT_CAP = 10_000;
    public static final int OUTBOX_PAGE_SIZE = 250;
    public static final int MAX_DELIVERY_ATTEMPTS = 8;

    /** What one fan-out did — delivered rows, transactions used, cut short or not. */
    public record FanoutReport(long delivered, int chunks, boolean truncated) {
    }

    private final NotificationRepository notificationRepository;
    private final NotificationDeliveryWriter deliveryWriter;
    private final NotificationOutboxRepository outboxRepository;
    private final com.example.demo.audit.AuditLogService auditLogService;
    private final TransactionTemplate fanoutTemplate;

    public NotificationService(NotificationRepository notificationRepository,
            NotificationDeliveryWriter deliveryWriter,
            NotificationOutboxRepository outboxRepository,
            com.example.demo.audit.AuditLogService auditLogService,
            PlatformTransactionManager transactionManager) {
        this.notificationRepository = notificationRepository;
        this.deliveryWriter = deliveryWriter;
        this.outboxRepository = outboxRepository;
        this.auditLogService = auditLogService;
        // S6.5 [H11]: every chunk commits in a transaction of its own, so the
        // caller's transaction never grows with the roster and one slow chunk
        // cannot hold the rest hostage.
        this.fanoutTemplate = new TransactionTemplate(transactionManager);
        this.fanoutTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Transactional
    public void notify(List<Long> recipientUserIds, String type, String title, String body, String link) {
        if (recipientUserIds == null || recipientUserIds.isEmpty()) {
            return;
        }
        recipientUserIds.stream().distinct().filter(java.util.Objects::nonNull).forEach(recipient -> {
            Notification n = new Notification();
            n.setRecipientUserId(recipient);
            n.setType(type);
            n.setTitle(title);
            n.setBody(body);
            n.setLink(link);
            notificationRepository.save(n);
        });
        auditLogService.log("system", "ADMIN", "CREATE", "Notification",
                "Notification '" + type + "' sent to " + recipientUserIds.size() + " recipient(s)", null);
    }

    /** Durable, uncapped student fanout. */
    public FanoutReport notifyFanout(List<Long> recipientUserIds, String type, String title, String body,
            String link) {
        return enqueueFanout(recipientUserIds, type, title, body, link, Integer.MAX_VALUE);
    }

    /**
     * Compatibility overload for callers/tests that deliberately request a
     * capped fanout. Production callers use the uncapped overload.
     */
    public FanoutReport notifyFanout(List<Long> recipientUserIds, String type, String title, String body,
            String link, int cap) {
        return enqueueFanout(recipientUserIds, type, title, body, link, Math.max(0, cap));
    }

    private FanoutReport enqueueFanout(List<Long> recipientUserIds, String type, String title, String body,
            String link, int limit) {
        if (recipientUserIds == null || recipientUserIds.isEmpty()) {
            return new FanoutReport(0, 0, false);
        }
        List<Long> targets = recipientUserIds.stream().distinct()
                .filter(java.util.Objects::nonNull).toList();
        if (targets.isEmpty()) {
            return new FanoutReport(0, 0, false);
        }
        limit = Math.min(targets.size(), limit);
        boolean truncated = limit < targets.size();
        List<Long> sendTo = targets.subList(0, limit);

        String eventKey = UUID.randomUUID().toString();
        for (int start = 0; start < sendTo.size(); start += FANOUT_CHUNK_SIZE) {
            List<Long> slice = sendTo.subList(start, Math.min(start + FANOUT_CHUNK_SIZE, sendTo.size()));
            fanoutTemplate.executeWithoutResult(status -> {
                List<NotificationOutboxDelivery> rows = slice.stream().map(recipient -> {
                    NotificationOutboxDelivery row = new NotificationOutboxDelivery();
                    row.setEventKey(eventKey);
                    row.setRecipientUserId(recipient);
                    row.setType(type);
                    row.setTitle(title);
                    row.setBody(body);
                    row.setLink(link);
                    return row;
                }).toList();
                outboxRepository.saveAll(rows);
            });
        }

        int batches = (sendTo.size() + OUTBOX_PAGE_SIZE - 1) / OUTBOX_PAGE_SIZE;
        for (int batch = 0; batch < batches; batch++) processPending(OUTBOX_PAGE_SIZE);
        long delivered = outboxRepository.countByEventKeyAndStatus(eventKey,
                NotificationOutboxDelivery.Status.DELIVERED.name());
        long pending = outboxRepository.countByEventKeyAndStatus(eventKey,
                NotificationOutboxDelivery.Status.PENDING.name())
                + outboxRepository.countByEventKeyAndStatus(eventKey,
                        NotificationOutboxDelivery.Status.RETRY.name());
        int chunks = (sendTo.size() + FANOUT_CHUNK_SIZE - 1) / FANOUT_CHUNK_SIZE;

        String message = truncated
                ? "Notification '" + type + "' truncated to " + limit + " of " + targets.size()
                        + " recipient(s); queued=" + sendTo.size() + ", delivered=" + delivered
                        + ", pending/retry=" + pending
                : "Notification '" + type + "' queued for " + sendTo.size() + " recipient(s); delivered="
                        + delivered + ", pending/retry=" + pending + ", chunks=" + chunks;
        if (truncated) {
            logger.warn(message);
        }
        auditLogService.log("system", "ADMIN", "CREATE", "Notification", message, null);
        return new FanoutReport(delivered, chunks, truncated);
    }

    /** Processes one bounded page; delivery row and notification commit atomically. */
    public int processPending(int pageSize) {
        List<NotificationOutboxDelivery> ready = outboxRepository
                .findByStatusInAndNextAttemptAtLessThanEqualOrderByIdAsc(
                        List.of("PENDING", "RETRY"), LocalDateTime.now(),
                        org.springframework.data.domain.PageRequest.of(0, Math.max(1, pageSize), Sort.by("id")));
        if (ready.isEmpty()) return 0;
        try {
            Integer delivered = fanoutTemplate.execute(status -> {
                int count = 0;
                for (NotificationOutboxDelivery candidate : ready) {
                    NotificationOutboxDelivery row = outboxRepository.lockById(candidate.getId()).orElse(null);
                    if (row == null || row.getStatus() == NotificationOutboxDelivery.Status.DELIVERED
                            || row.getStatus() == NotificationOutboxDelivery.Status.FAILED
                            || row.getNextAttemptAt().isAfter(LocalDateTime.now())) continue;
                    deliveryWriter.write(notificationFor(row));
                    row.setStatus(NotificationOutboxDelivery.Status.DELIVERED);
                    row.setDeliveredAt(LocalDateTime.now());
                    row.setLastError(null);
                    count++;
                }
                notificationRepository.flush();
                return count;
            });
            return delivered == null ? 0 : delivered;
        } catch (RuntimeException pageFailure) {
            // Isolate an offending recipient after the page transaction rolls
            // back; healthy recipients in the same page still get delivered.
            int delivered = 0;
            for (NotificationOutboxDelivery candidate : ready) {
                try {
                    Boolean sent = fanoutTemplate.execute(status -> {
                        NotificationOutboxDelivery row = outboxRepository.lockById(candidate.getId()).orElse(null);
                        if (row == null || row.getStatus() == NotificationOutboxDelivery.Status.DELIVERED
                                || row.getStatus() == NotificationOutboxDelivery.Status.FAILED
                                || row.getNextAttemptAt().isAfter(LocalDateTime.now())) return false;
                        deliveryWriter.write(notificationFor(row));
                        row.setStatus(NotificationOutboxDelivery.Status.DELIVERED);
                        row.setDeliveredAt(LocalDateTime.now());
                        row.setLastError(null);
                        return true;
                    });
                    if (Boolean.TRUE.equals(sent)) delivered++;
                } catch (RuntimeException recipientFailure) {
                    recordFailure(candidate.getId(), recipientFailure);
                }
            }
            return delivered;
        }
    }

    private Notification notificationFor(NotificationOutboxDelivery row) {
        Notification notification = new Notification();
        notification.setRecipientUserId(row.getRecipientUserId());
        notification.setType(row.getType());
        notification.setTitle(row.getTitle());
        notification.setBody(row.getBody());
        notification.setLink(row.getLink());
        notification.setDeliveryKey(row.getEventKey() + ":" + row.getRecipientUserId());
        return notification;
    }

    private void recordFailure(Long id, RuntimeException failure) {
        fanoutTemplate.executeWithoutResult(status -> outboxRepository.lockById(id).ifPresent(row -> {
            if (row.getStatus() == NotificationOutboxDelivery.Status.DELIVERED
                    || row.getStatus() == NotificationOutboxDelivery.Status.FAILED) return;
            row.setAttempts(row.getAttempts() + 1);
            row.setLastError(failure.getClass().getSimpleName());
            if (row.getAttempts() >= MAX_DELIVERY_ATTEMPTS) {
                row.setStatus(NotificationOutboxDelivery.Status.FAILED);
            } else {
                row.setStatus(NotificationOutboxDelivery.Status.RETRY);
                row.setNextAttemptAt(LocalDateTime.now().plusSeconds(
                        Math.min(3600, 1L << Math.min(row.getAttempts(), 12))));
            }
        }));
    }

    public record DeliveryReport(long pending, long retrying, long failed, long delivered) { }
    public record DeliveryItem(Long id, String eventKey, Long recipientUserId, String type,
            String status, int attempts, String lastError, LocalDateTime createdAt,
            LocalDateTime nextAttemptAt, LocalDateTime deliveredAt) { }

    public DeliveryReport deliveryReport() {
        return new DeliveryReport(
                outboxRepository.countByStatus("PENDING"), outboxRepository.countByStatus("RETRY"),
                outboxRepository.countByStatus("FAILED"), outboxRepository.countByStatus("DELIVERED"));
    }

    public List<DeliveryItem> deliveryItems(String status, int page) {
        NotificationOutboxDelivery.Status parsed = NotificationOutboxDelivery.Status.valueOf(status);
        return outboxRepository.findByStatusOrderByIdDesc(parsed.name(),
                        PageRequest.of(Math.max(0, page), PAGE_SIZE))
                .map(row -> new DeliveryItem(row.getId(), row.getEventKey(), row.getRecipientUserId(), row.getType(),
                        row.getStatus().name(), row.getAttempts(), row.getLastError(), row.getCreatedAt(),
                        row.getNextAttemptAt(), row.getDeliveredAt()))
                .getContent();
    }

    @Transactional
    public boolean retryFailedDelivery(Long id) {
        NotificationOutboxDelivery row = outboxRepository.lockById(id).orElse(null);
        if (row == null || row.getStatus() != NotificationOutboxDelivery.Status.FAILED) return false;
        row.setStatus(NotificationOutboxDelivery.Status.RETRY);
        row.setAttempts(0);
        row.setLastError(null);
        row.setNextAttemptAt(LocalDateTime.now());
        outboxRepository.save(row);
        auditLogService.log("system", "ADMIN", "NOTIFICATION_RETRY", "NotificationOutboxDelivery",
                "Retry requested for notification delivery " + id, null);
        return true;
    }

    public List<Notification> findMine(Long userId, Boolean unreadOnly, int page) {
        Pageable pageable = PageRequest.of(Math.max(0, page), PAGE_SIZE);
        if (Boolean.TRUE.equals(unreadOnly)) {
            return notificationRepository.findByRecipientUserIdAndReadFalseOrderByCreatedAtDesc(userId);
        }
        return notificationRepository.findByRecipientUserIdOrderByCreatedAtDesc(userId, pageable);
    }

    @Transactional
    public boolean markRead(Long userId, Long notificationId) {
        Notification notification = notificationRepository.findById(notificationId).orElse(null);
        if (notification == null || !notification.getRecipientUserId().equals(userId)) {
            return false;
        }
        notification.setRead(true);
        notificationRepository.save(notification);
        return true;
    }

    @Transactional
    public void markAllRead(Long userId) {
        notificationRepository.findByRecipientUserIdAndReadFalseOrderByCreatedAtDesc(userId)
                .forEach(n -> n.setRead(true));
    }

    public long unreadCount(Long userId) {
        return notificationRepository.countByRecipientUserIdAndReadFalse(userId);
    }
}
