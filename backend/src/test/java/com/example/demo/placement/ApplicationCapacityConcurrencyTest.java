package com.example.demo.placement;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import com.example.demo.auth.Role;
import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;
import com.example.demo.company.Company;
import com.example.demo.company.CompanyRepository;
import com.example.demo.student.Student;
import com.example.demo.student.StudentRepository;

/** Proves two independent reviewers cannot consume the same final seat. */
@SpringBootTest
class ApplicationCapacityConcurrencyTest {
    @Autowired private ApplicationService applicationService;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private VacancyRepository vacancyRepository;
    @Autowired private PlacementRepository placementRepository;
    @Autowired private CompanyRepository companyRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private UserRepository userRepository;

    private String suffix() { return Long.toString(System.nanoTime()); }

    @Test
    void concurrentAcceptanceOfTwoApplicantsNeverExceedsOneSlot() throws Exception {
        String suffix = suffix();
        Company company = new Company();
        company.setName("Concurrent capacity " + suffix);
        Long companyId = companyRepository.save(company).getId();

        UserEntity companyUser = new UserEntity("capacity-company-" + suffix, "hash", Role.COMPANY);
        companyUser.setCompanyId(companyId);
        companyUser.setMustChangePassword(false);
        companyUser = userRepository.save(companyUser);

        Vacancy advert = new Vacancy("Single seat " + suffix, "Description", companyId, "Kampala", "",
                "PUBLISHED", LocalDate.now().plusMonths(1), LocalDate.now());
        advert.setSlots(1);
        advert = vacancyRepository.save(advert);

        Long first = application(advert, suffix + "a");
        Long second = application(advert, suffix + "b");
        Long advertId = advert.getId();
        Long firstId = first;
        Long secondId = second;
        UserEntity reviewer = companyUser;

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<Boolean> a = pool.submit(() -> accept(reviewer, firstId, ready, start));
            Future<Boolean> b = pool.submit(() -> accept(reviewer, secondId, ready, start));
            ready.await();
            start.countDown();

            assertThat(a.get() ^ b.get()).isTrue();
        } finally {
            pool.shutdownNow();
        }

        assertThat(applicationRepository.countByVacancyIdAndStatus(advertId, Application.Status.ACCEPTED)).isEqualTo(1);
        assertThat(applicationRepository.countByVacancyIdAndStatus(advertId, Application.Status.SHORTLISTED)).isEqualTo(1);
        assertThat(placementRepository.findAll().stream().filter(p -> advertId.equals(p.getVacancyId()))).hasSize(1);
        assertThat(vacancyRepository.findById(advertId).orElseThrow().getStatus()).isEqualTo(Vacancy.Status.CLOSED);
    }

    private boolean accept(UserEntity reviewer, Long applicationId, CountDownLatch ready, CountDownLatch start) {
        ready.countDown();
        try {
            start.await();
            applicationService.transition(reviewer, applicationId, Application.Status.ACCEPTED);
            return true;
        } catch (IllegalStateException rejectedByCapacity) {
            return false;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private Long application(Vacancy advert, String suffix) {
        UserEntity studentUser = new UserEntity("capacity-student-" + suffix, "hash", Role.STUDENT);
        studentUser.setMustChangePassword(false);
        studentUser.setUniversityId(userRepository.findByUsername("university").orElseThrow().getUniversityId());
        studentUser = userRepository.save(studentUser);

        Student student = new Student();
        student.setUserId(studentUser.getId());
        student.setUniversityId(studentUser.getUniversityId());
        student.setFirstName("Capacity");
        student.setLastName(suffix);
        student.setStudentNumber("CS" + suffix);
        student.setRegistrationNumber("CR" + suffix);
        student.setDegreeProgram("Computer Science");
        student = studentRepository.save(student);

        Application application = new Application();
        application.setVacancyId(advert.getId());
        application.setCompanyId(advert.getCompanyId());
        application.setStudentId(student.getId());
        application.setStatus(Application.Status.SHORTLISTED);
        return applicationRepository.save(application).getId();
    }
}
