package com.example.demo.placement;

import java.time.LocalDateTime;

/** Super-admin view of one advert's publication to one university. */
public record OpportunityDistributionRow(
        Long offerId,
        Long opportunityId,
        String title,
        String externalOrgName,
        Long universityId,
        String universityName,
        String universityShortForm,
        String publicationStatus,
        LocalDateTime publishedAt,
        LocalDateTime universityRespondedAt,
        String universityResponseNote,
        String studentFeedStatus,
        LocalDateTime studentFeedPublishedAt,
        LocalDateTime studentFeedClosedAt,
        String opportunityStatus) {
}
