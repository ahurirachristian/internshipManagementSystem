package com.example.demo.placement;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Student-safe advert detail. Internal provenance, moderation data and tenant IDs are omitted. */
public record OpportunityDetail(
        Long id, String title, String description, String location, String externalOrgName,
        String workMode, LocalDate deadline, String status, LocalDateTime sharedAt, String shareNote,
        boolean applied, int applicationCount, String responsibilities, String deliverablesExpected,
        String benefits, String requiredSkills, String niceToHave, String toolsTechnologies,
        Boolean safetyOrientationRequired, String safetyNotes, String country, String city,
        String addressDetail, Integer durationWeeks, LocalDate startDate, LocalDate endDate,
        Boolean isPaid, BigDecimal stipendAmount, String stipendCurrency, String stipendPeriod,
        String eligibilityNotes, String contactPersonName, String contactRole, String contactEmail,
        String contactPhone, String applicationInstructions, String applicationEmail,
        String applicationPhone, String applicationUrl, String requiredAttachments, String applicationQuestions,
        String applicationRequiredDocuments,
        List<OpportunityAttachmentItem> attachments) {
}
