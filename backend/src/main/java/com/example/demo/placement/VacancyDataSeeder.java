package com.example.demo.placement;

import java.time.LocalDate;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@Order(39)
public class VacancyDataSeeder implements CommandLineRunner {

    private final VacancyRepository vacancyRepository;

    public VacancyDataSeeder(VacancyRepository vacancyRepository) {
        this.vacancyRepository = vacancyRepository;
    }

    @Override
    public void run(String... args) {
        if (vacancyRepository.count() == 0) {
            LocalDate today = LocalDate.now();
            LocalDate deadline = today.plusDays(30);

            // Demo company adverts follow the same moderation path as real submissions.
            vacancyRepository.save(companyAdvert("Software Development Intern",
                    "Join Airtel Uganda's IT team for a 3-month internship in software development.",
                    1L, "Currently enrolled in a Computer Science or IT program", today, deadline));
            vacancyRepository.save(companyAdvert("Network Operations Intern",
                    "Assist the Network Operations team with monitoring and maintaining telecom infrastructure.",
                    1L, "Enrolled in Telecommunications or Electronics Engineering", today, deadline));
            vacancyRepository.save(companyAdvert("Mobile Money Operations Intern",
                    "Support the Mobile Money team with customer support and operations.",
                    2L, "Enrolled in Business, IT, or related program", today, deadline));
        }
    }

    private Vacancy companyAdvert(String title, String description, Long companyId, String requirements,
            LocalDate createdAt, LocalDate deadline) {
        Vacancy advert = new Vacancy(title, description, companyId, "Kampala", requirements,
                Vacancy.Status.PENDING_REVIEW.name(), deadline, createdAt);
        advert.setOrigin(Vacancy.Origin.COMPANY);
        advert.setSourceKind(Vacancy.SourceKind.COMPANY_DIRECT);
        advert.setVerificationStatus(Vacancy.VerificationStatus.UNVERIFIED);
        return advert;
    }
}
