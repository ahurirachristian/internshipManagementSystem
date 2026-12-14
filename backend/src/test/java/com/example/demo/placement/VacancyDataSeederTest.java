package com.example.demo.placement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class VacancyDataSeederTest {

    @Test
    void demoCompanyVacanciesStartInModerationWithLiveDeadlines() {
        VacancyRepository repository = mock(VacancyRepository.class);
        when(repository.count()).thenReturn(0L);
        when(repository.save(org.mockito.ArgumentMatchers.any(Vacancy.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        new VacancyDataSeeder(repository).run();

        ArgumentCaptor<Vacancy> captor = ArgumentCaptor.forClass(Vacancy.class);
        verify(repository, org.mockito.Mockito.times(3)).save(captor.capture());
        List<Vacancy> adverts = new ArrayList<>(captor.getAllValues());
        assertThat(adverts).hasSize(3);
        assertThat(adverts).allSatisfy(advert -> {
            assertThat(advert.getOrigin()).isEqualTo(Vacancy.Origin.COMPANY);
            assertThat(advert.getSourceKind()).isEqualTo(Vacancy.SourceKind.COMPANY_DIRECT);
            assertThat(advert.getStatus()).isEqualTo(Vacancy.Status.PENDING_REVIEW);
            assertThat(advert.getVerificationStatus()).isEqualTo(Vacancy.VerificationStatus.UNVERIFIED);
            assertThat(advert.getCreatedAt()).isEqualTo(LocalDate.now());
            assertThat(advert.getDeadline()).isAfterOrEqualTo(LocalDate.now());
        });
    }

    @Test
    void existingVacanciesPreventDemoRowsFromBeingSeededAgain() {
        VacancyRepository repository = mock(VacancyRepository.class);
        when(repository.count()).thenReturn(1L);

        new VacancyDataSeeder(repository).run();

        verify(repository, org.mockito.Mockito.never()).save(org.mockito.ArgumentMatchers.any(Vacancy.class));
    }
}
