package com.example.demo.placement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import com.example.demo.auth.Role;
import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;
import com.example.demo.company.Company;
import com.example.demo.company.CompanyRepository;
import com.example.demo.student.Student;
import com.example.demo.student.StudentRepository;
import com.example.demo.university.University;
import com.example.demo.university.UniversityRepository;

/** S8.2: published edits are hidden pending re-verification; history is audience scoped. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class OpportunityReverificationAndHistoryTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private CompanyRepository companyRepository;
    @Autowired private VacancyRepository vacancyRepository;
    @Autowired private OpportunityShareRepository shareRepository;
    @Autowired private OpportunityStatusHistoryRepository historyRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private UniversityRepository universityRepository;

    private String suffix() { return Long.toString(System.nanoTime()); }

    private RequestPostProcessor as(UserEntity actor) {
        return user(actor.getUsername()).authorities(new SimpleGrantedAuthority(actor.getRole().name()));
    }

    private UserEntity account(String name, Role role, Long companyId, Long universityId) {
        UserEntity user = new UserEntity(name + suffix(), "hash", role);
        user.setCompanyId(companyId);
        user.setUniversityId(universityId);
        user.setMustChangePassword(false);
        return userRepository.save(user);
    }

    private long university() {
        String tag = suffix();
        return universityRepository.save(new University(("RV" + tag + "00000000000000").substring(0, 15), "Review " + tag)).getId();
    }

    private Vacancy publishedAdvert(UserEntity owner) {
        Vacancy advert = new Vacancy("Published role", "Published description", owner.getCompanyId(),
                "Kampala", "Existing requirement", Vacancy.Status.PUBLISHED.name(),
                LocalDate.now().plusDays(30), LocalDate.now());
        advert.setOrigin(Vacancy.Origin.COMPANY);
        advert.setVerificationStatus(Vacancy.VerificationStatus.VERIFIED);
        advert.setVerifiedBy(userRepository.findByUsername("admin").orElseThrow().getId());
        advert.setVerifiedAt(LocalDateTime.now());
        return vacancyRepository.save(advert);
    }

    private void share(Vacancy advert, long universityId, UserEntity sharedBy) {
        OpportunityShare row = new OpportunityShare();
        row.setVacancyId(advert.getId());
        row.setUniversityId(universityId);
        row.setSharedBy(sharedBy.getId());
        row.setSharedAt(LocalDateTime.now());
        shareRepository.save(row);
    }

    private UserEntity student(long universityId) {
        UserEntity account = account("rvstudent", Role.STUDENT, null, universityId);
        Student student = new Student();
        student.setUserId(account.getId());
        student.setUniversityId(universityId);
        student.setFirstName("Review");
        student.setLastName("Student");
        student.setStudentNumber("RV" + suffix());
        student.setRegistrationNumber("REG" + suffix());
        student.setDegreeProgram("Computer Science");
        student.setStartDate(LocalDate.now());
        studentRepository.save(student);
        return account;
    }

    @Test
    void materialEditHidesSharedAdvertUntilSuperAdminReverifiesIt() throws Exception {
        Company company = new Company();
        company.setName("Reverification Company " + suffix());
        long companyId = companyRepository.save(company).getId();
        UserEntity owner = account("rvcompany", Role.COMPANY, companyId, null);
        long universityId = university();
        UserEntity student = student(universityId);
        Vacancy advert = publishedAdvert(owner);
        share(advert, universityId, userRepository.findByUsername("admin").orElseThrow());

        mockMvc.perform(get("/api/opportunities").with(as(student)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(advert.getId()));

        mockMvc.perform(put("/api/opportunities/{id}", advert.getId()).with(as(owner))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Changed role terms","description":"Updated responsibilities and expectations",
                                 "location":"Kampala","requirements":"New skills","deadline":"2027-01-30"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_REVIEW"))
                .andExpect(jsonPath("$.verificationStatus").value("UNVERIFIED"));

        assertThat(historyRepository.findByVacancyIdOrderByChangedAtAsc(advert.getId()))
                .extracting(OpportunityStatusHistory::getFromStatus, OpportunityStatusHistory::getToStatus)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("PUBLISHED", "PENDING_REVIEW"));
        mockMvc.perform(get("/api/opportunities").with(as(student)))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());

        mockMvc.perform(post("/api/opportunities/{id}/transition", advert.getId())
                        .with(as(userRepository.findByUsername("admin").orElseThrow()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PUBLISHED\",\"verificationNote\":\"Updated terms checked\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/opportunities").with(as(student)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("Changed role terms"));
    }

    @Test
    void historyIsVisibleOnlyToTheAdvertAudienceAndEachUniversitySeesItsOwnRelayRows() throws Exception {
        Company company = new Company();
        company.setName("History Company " + suffix());
        long companyId = companyRepository.save(company).getId();
        UserEntity owner = account("histcompany", Role.COMPANY, companyId, null);
        Vacancy advert = publishedAdvert(owner);
        long uniA = university();
        long uniB = university();
        UserEntity admin = userRepository.findByUsername("admin").orElseThrow();
        share(advert, uniA, admin);
        share(advert, uniB, admin);
        UserEntity studentA = student(uniA);

        addHistory(advert, null, "PENDING_REVIEW", "PUBLISHED");
        addHistory(advert, uniA, "OFFERED", "ACCEPTED");
        addHistory(advert, uniB, "OFFERED", "DECLINED");

        mockMvc.perform(get("/api/opportunities/{id}/history", advert.getId()).with(as(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3));
        mockMvc.perform(get("/api/opportunities/{id}/history", advert.getId()).with(as(owner)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));

        UserEntity supervisorA = account("histsup", Role.SUPERVISOR, null, uniA);
        mockMvc.perform(get("/api/opportunities/{id}/history", advert.getId()).with(as(supervisorA)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        mockMvc.perform(get("/api/opportunities/{id}/history", advert.getId()).with(as(studentA)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));

        UserEntity plainAdmin = account("plainadmin", Role.ADMIN, null, null);
        mockMvc.perform(get("/api/opportunities/{id}/history", advert.getId()).with(as(plainAdmin)))
                .andExpect(status().isForbidden());
        Company rivalCompany = new Company();
        rivalCompany.setName("Rival " + suffix());
        UserEntity rival = account("rivalco", Role.COMPANY, companyRepository.save(rivalCompany).getId(), null);
        mockMvc.perform(get("/api/opportunities/{id}/history", advert.getId()).with(as(rival)))
                .andExpect(status().isNotFound());
    }

    private void addHistory(Vacancy advert, Long universityId, String from, String to) {
        OpportunityStatusHistory row = new OpportunityStatusHistory();
        row.setVacancyId(advert.getId());
        row.setUniversityId(universityId);
        row.setFromStatus(from);
        row.setToStatus(to);
        row.setChangedBy(1L);
        historyRepository.save(row);
    }
}
