package com.example.demo.placement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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

/**
 * Opportunity plan §8.1 baseline inverted at S7.4.
 *
 * <p>These tests originally pinned the legacy vacancy-read leaks. At S7.4 they
 * were inverted to assert the corrected access rules: super-admin-only global
 * reads and company-owned company reads. The status endpoint has been retired.
 *
 * <pre>
 * // placement/VacancyController.java:48-51
 * &#64;GetMapping
 * public List&lt;Vacancy&gt; getAllVacancies() {
 *     return vacancyService.findAll();
 * }
 * </pre>
 *
 * <p>Student browsing and the admin count have been moved to the audience-scoped
 * opportunity API before this legacy surface was closed.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class VacancyVisibilityBaselineTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CompanyRepository companyRepository;

    @Autowired
    private VacancyRepository vacancyRepository;

    @Autowired
    private StudentRepository studentRepository;

    private String suffix() {
        return Long.toString(System.nanoTime());
    }

    /** The university the seeded {@code university} supervisor belongs to. */
    private Long uniA() {
        return userRepository.findByUsername("university").orElseThrow().getUniversityId();
    }

    private Long createCompany(String name) {
        Company company = new Company();
        company.setName(name);
        return companyRepository.save(company).getId();
    }

    private Vacancy vacancy(Long companyId, String title) {
        return vacancyRepository.save(new Vacancy(title, "A description of the role",
                companyId, "Kampala", "Some requirements", "OPEN",
                LocalDate.now().plusMonths(2), LocalDate.now()));
    }

    /** Every fixture account clears the must-change-password gate (P4). */
    private UserEntity account(String username, Role role) {
        UserEntity user = new UserEntity(username, "hash", role);
        user.setMustChangePassword(false);
        return userRepository.save(user);
    }

    private RequestPostProcessor as(UserEntity created) {
        return user(created.getUsername())
                .authorities(new SimpleGrantedAuthority(created.getRole().name()));
    }

    private RequestPostProcessor asStudent() {
        UserEntity studentUser = account("visstud" + suffix(), Role.STUDENT);
        studentUser.setUniversityId(uniA());

        Student student = new Student();
        student.setUserId(studentUser.getId());
        student.setUniversityId(uniA());
        student.setFirstName("Grace");
        student.setLastName("Hopper");
        student.setStudentNumber("VIS" + suffix());
        student.setRegistrationNumber("VISREG" + suffix());
        student.setDegreeProgram("BSc CS");
        studentRepository.save(student);

        return as(studentUser);
    }

    private RequestPostProcessor asCompanyUser(Long companyId) {
        UserEntity companyUser = account("visco" + suffix(), Role.COMPANY);
        companyUser.setCompanyId(companyId);
        return as(companyUser);
    }

    private RequestPostProcessor asSupervisor(Long universityId) {
        UserEntity supervisor = account("vissup" + suffix(), Role.SUPERVISOR);
        supervisor.setUniversityId(universityId);
        return as(supervisor);
    }

    /**
     * The seeded {@code admin} row carries superAdmin=true (DataSeeder:63-69), so
     * AuthorityRefreshFilter grants it {@code super_admin} on every request. Using
     * the real row rather than a synthetic principal keeps this honest.
     */
    private RequestPostProcessor asSuperAdmin() {
        return user("admin").authorities(new SimpleGrantedAuthority("ADMIN"));
    }

    @Test
    void studentCannotListEveryVacancyAcrossCompanies() throws Exception {
        Long airtel = createCompany("Baseline Telco");
        Long mtn = createCompany("Baseline Mobile");
        vacancy(airtel, "Telco software intern");
        vacancy(mtn, "Mobile money intern");

        mockMvc.perform(get("/api/vacancies").with(asStudent()))
                .andExpect(status().isForbidden());
    }

    @Test
    void studentCannotReadASingleVacancyById() throws Exception {
        Vacancy theirs = vacancy(createCompany("Baseline Solo"), "A private advert");

        mockMvc.perform(get("/api/vacancies/" + theirs.getId()).with(asStudent()))
                .andExpect(status().isForbidden());
    }

    @Test
    void companyCannotUseGlobalVacancyList() throws Exception {
        vacancy(createCompany("Baseline Rival"), "Rival advert");
        RequestPostProcessor mine = asCompanyUser(createCompany("Baseline Mine"));

        mockMvc.perform(get("/api/vacancies").with(mine))
                .andExpect(status().isForbidden());
    }

    @Test
    void companyScopedEndpointRejectsOtherCompany() throws Exception {
        Long rivalCompany = createCompany("Baseline Target");
        vacancy(rivalCompany, "Target advert");
        RequestPostProcessor mine = asCompanyUser(createCompany("Baseline Prober"));

        mockMvc.perform(get("/api/vacancies/company/" + rivalCompany).with(mine))
                .andExpect(status().isForbidden());
    }

    @Test
    void statusEndpointIsRetired() throws Exception {
        mockMvc.perform(get("/api/vacancies/status").param("status", "OPEN").with(asSuperAdmin()))
                .andExpect(status().isNotFound());
    }

    @Test
    void supervisorCannotUseGlobalVacancyList() throws Exception {
        vacancy(createCompany("Baseline Across"), "Advert from elsewhere");

        mockMvc.perform(get("/api/vacancies").with(asSupervisor(uniA())))
                .andExpect(status().isForbidden());
    }

    @Test
    void companyCanReadOwnCompanyVacancies() throws Exception {
        Long companyId = createCompany("Baseline Own Company");
        vacancy(companyId, "Own advert");
        String body = mockMvc.perform(get("/api/vacancies/company/" + companyId)
                .with(asCompanyUser(companyId)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).contains("Own advert");
    }

    // --- Guard cases: anonymity is rejected, only a super admin can read globally. ---

    @Test
    void anonymousIsRejected() throws Exception {
        mockMvc.perform(get("/api/vacancies"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void superAdminCanListEveryVacancy() throws Exception {
        vacancy(createCompany("Baseline Admin"), "Admin-visible advert");

        // R1's only legitimate audience. Must stay 200 through S7.4.
        mockMvc.perform(get("/api/vacancies").with(asSuperAdmin()))
                .andExpect(status().isOk());
    }
}
