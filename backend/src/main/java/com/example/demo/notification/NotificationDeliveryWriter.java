package com.example.demo.notification;

import org.springframework.stereotype.Component;

/** Persistence boundary kept separate so the outbox worker can isolate store failures. */
@Component
public class NotificationDeliveryWriter {
    private final NotificationRepository notificationRepository;

    public NotificationDeliveryWriter(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public void write(Notification notification) {
        notificationRepository.save(notification);
    }
}
