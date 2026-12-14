package com.example.demo.placement;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Student-safe snapshot of the advert that produced a placement. */
public record PlacementOpportunitySnapshot(
        String title,
        String description,
        String externalOrgName,
        String location,
        LocalDate startDate,
        LocalDate endDate,
        Integer durationWeeks,
        String workMode,
        Boolean isPaid,
        BigDecimal stipendAmount,
        String stipendCurrency,
        String stipendPeriod,
        String deliverablesExpected) {

    public static PlacementOpportunitySnapshot from(Vacancy vacancy) {
        return new PlacementOpportunitySnapshot(
                vacancy.getTitle(), vacancy.getDescription(), vacancy.getExternalOrgName(), vacancy.getLocation(),
                vacancy.getStartDate(), vacancy.getEndDate(), vacancy.getDurationWeeks(),
                vacancy.getWorkMode() == null ? null : vacancy.getWorkMode().name(), vacancy.getIsPaid(),
                vacancy.getStipendAmount(), vacancy.getStipendCurrency(), vacancy.getStipendPeriod(),
                vacancy.getDeliverablesExpected());
    }
}
