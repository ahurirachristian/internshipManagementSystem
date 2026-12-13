package com.example.demo.placement;

import java.time.LocalDate;
import java.time.ZoneId;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Daily Kampala-time expiry sweep; persisted status makes retries idempotent. */
@Component
public class OpportunityExpiryScheduler {
    private static final ZoneId OPPORTUNITY_ZONE = ZoneId.of("Africa/Kampala");
    private final OpportunityTransitionService transitionService;

    public OpportunityExpiryScheduler(OpportunityTransitionService transitionService) {
        this.transitionService = transitionService;
    }

    @Scheduled(cron = "0 5 0 * * *", zone = "Africa/Kampala")
    public void expirePastDeadlines() {
        transitionService.expirePastDeadlines(LocalDate.now(OPPORTUNITY_ZONE));
    }
}
