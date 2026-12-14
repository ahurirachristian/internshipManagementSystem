package com.example.demo.placement;

import java.time.LocalDateTime;

public record ApplicationTimelineItem(String fromStatus, String toStatus, String actorRole,
        String reason, LocalDateTime changedAt) { }
