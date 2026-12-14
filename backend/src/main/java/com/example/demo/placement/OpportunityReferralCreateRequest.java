package com.example.demo.placement;

import java.time.LocalDate;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record OpportunityReferralCreateRequest(
        @NotBlank @Size(max = 200) String title,
        @NotBlank String description,
        @NotBlank @Size(max = 200) String externalOrgName,
        @Size(max = 200) String location,
        @NotNull LocalDate deadline,
        @NotBlank @Size(max = 500) String sourceReference,
        @Size(max = 500) String note) { }
