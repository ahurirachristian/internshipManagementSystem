package com.example.demo.notification;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Bounded polling worker for queued/retryable in-app notification deliveries. */
@Component
public class NotificationOutboxScheduler {
    private final NotificationService notificationService;

    public NotificationOutboxScheduler(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @Scheduled(fixedDelayString = "${ims.notifications.outbox-poll-ms:5000}")
    public void dispatchReadyDeliveries() {
        notificationService.processPending(NotificationService.OUTBOX_PAGE_SIZE);
    }
}
