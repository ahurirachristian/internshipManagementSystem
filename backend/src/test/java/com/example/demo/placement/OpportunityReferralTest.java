package com.example.demo.placement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;

import com.example.demo.auth.Role;
import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;
import com.example.demo.notification.NotificationRepository;
import com.example.demo.student.Student;
import com.example.demo.student.StudentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class OpportunityReferralTest {
    private static final long UNI_A = 73101L;
    private static final long UNI_B = 73102L;

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired StudentRepository students;
    @Autowired OpportunityReferralRepository referrals;
    @Autowired VacancyRepository vacancies;
    @Autowired OpportunityShareRepository shares;
    @Autowired NotificationRepository notifications;

    private String suffix() { return Long.toString(System.nanoTime()); }

    private UserEntity account(String name, Role role, Long universityId) {
        UserEntity user = new UserEntity(name + suffix(), "hash", role);
        user.setMustChangePassword(false);
        user.setUniversityId(universityId);
        return users.save(user);
    }

    private UserEntity studentAccount(Long universityId) {
        UserEntity user = account("refstudent", Role.STUDENT, universityId);
        Student student = new Student();
        student.setUserId(user.getId());
        student.setUniversityId(universityId);
        student.setFirstName("Referral");
        student.setLastName("Student");
        student.setRegistrationNumber("REG" + suffix());
        student.setStudentNumber("STU" + suffix());
        student.setDegreeProgram("Computer Science");
        students.save(student);
        return user;
    }

    private RequestPostProcessor as(UserEntity actor) {
        return user(actor.getUsername()).authorities(new SimpleGrantedAuthority(actor.getRole().name()));
    }

    private String requestBody(String overrides) {
        return "{\"title\":\"Data internship\",\"description\":\"Join the engineering team\","
                + "\"externalOrgName\":\"Example Labs\",\"location\":\"Kampala\","
                + "\"deadline\":\"" + LocalDate.now().plusDays(30) + "\","
                + "\"sourceReference\":\"https://example.org/internship\",\"note\":\"Good fit\""
                + (overrides == null ? "" : "," + overrides) + "}";
    }

    private Long submit(UserEntity student) throws Exception {
        String response = mvc.perform(post("/api/opportunity-referrals").with(as(student))
                .contentType(MediaType.APPLICATION_JSON).content(requestBody("\"universityId\":99999,\"studentId\":99999")))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn().getResponse().getContentAsString();
        Number id = com.jayway.jsonpath.JsonPath.read(response, "$.id");
        return id.longValue();
    }

    @Test
    void submissionIsPrivateAndDerivesStudentAndUniversityFromProfile() throws Exception {
        UserEntity student = studentAccount(UNI_A);
        Long id = submit(student);
        OpportunityReferral row = referrals.findById(id).orElseThrow();
        assertThat(row.getUniversityId()).isEqualTo(UNI_A);
        assertThat(row.getSubmittedBy()).isEqualTo(student.getId());
        assertThat(row.getStudentId()).isEqualTo(students.findByUserId(student.getId()).orElseThrow().getId());
        assertThat(row.getVacancyId()).isNull();
        assertThat(vacancies.findAll()).noneMatch(v -> "Data internship".equals(v.getTitle()));
        mvc.perform(get("/api/opportunity-referrals/mine").with(as(student)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(id));
        UserEntity other = studentAccount(UNI_A);
        mvc.perform(get("/api/opportunity-referrals/mine").with(as(other)))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
        mvc.perform(get("/api/opportunity-referrals/queue").with(as(account("reviewa", Role.SUPERVISOR, UNI_A))))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(id));
        mvc.perform(get("/api/opportunity-referrals/queue").with(as(account("reviewb", Role.SUPERVISOR, UNI_B))))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
        mvc.perform(get("/api/opportunities").with(as(other)))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void approvalCreatesUniversityShareAndNotifiesReferrer() throws Exception {
        UserEntity student = studentAccount(UNI_A);
        Long id = submit(student);
        UserEntity reviewer = account("approve", Role.SUPERVISOR, UNI_A);
        mvc.perform(post("/api/opportunity-referrals/{id}/review", id).with(as(reviewer))
                .contentType(MediaType.APPLICATION_JSON).content("{\"decision\":\"APPROVED\",\"note\":\"Verified source\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.vacancyId").isNumber());
        OpportunityReferral referral = referrals.findById(id).orElseThrow();
        Vacancy advert = vacancies.findById(referral.getVacancyId()).orElseThrow();
        assertThat(advert.getOrigin()).isEqualTo(Vacancy.Origin.UNIVERSITY);
        assertThat(advert.getSourceKind()).isEqualTo(Vacancy.SourceKind.REFERRAL);
        assertThat(advert.getVerificationStatus()).isEqualTo(Vacancy.VerificationStatus.VERIFIED);
        assertThat(shares.findByVacancyIdAndUniversityId(advert.getId(), UNI_A)).isPresent();
        assertThat(notifications.findAll()).anyMatch(n -> student.getId().equals(n.getRecipientUserId())
                && "OPPORTUNITY_REFERRAL_REVIEWED".equals(n.getType()));
        mvc.perform(get("/api/opportunities").with(as(student)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(advert.getId()));
        UserEntity other = studentAccount(UNI_B);
        mvc.perform(get("/api/opportunities").with(as(other)))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void rejectionPersistsReasonNotifiesStudentAndCannotBeReviewedByOtherUniversity() throws Exception {
        UserEntity student = studentAccount(UNI_A);
        Long id = submit(student);
        UserEntity foreignReviewer = account("foreignreview", Role.SUPERVISOR, UNI_B);
        mvc.perform(post("/api/opportunity-referrals/{id}/review", id).with(as(foreignReviewer))
                .contentType(MediaType.APPLICATION_JSON).content("{\"decision\":\"REJECTED\",\"note\":\"No fit\"}"))
                .andExpect(status().isNotFound());
        UserEntity reviewer = account("decline", Role.SUPERVISOR, UNI_A);
        mvc.perform(post("/api/opportunity-referrals/{id}/review", id).with(as(reviewer))
                .contentType(MediaType.APPLICATION_JSON).content("{\"decision\":\"REJECTED\",\"note\":\"Outside placement policy\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"));
        assertThat(referrals.findById(id).orElseThrow().getReviewNote()).isEqualTo("Outside placement policy");
        assertThat(referrals.findById(id).orElseThrow().getVacancyId()).isNull();
        assertThat(notifications.findAll()).anyMatch(n -> student.getId().equals(n.getRecipientUserId())
                && "OPPORTUNITY_REFERRAL_REVIEWED".equals(n.getType()));
        mvc.perform(post("/api/opportunity-referrals/{id}/review", id).with(as(reviewer))
                .contentType(MediaType.APPLICATION_JSON).content("{\"decision\":\"APPROVED\"}"))
                .andExpect(status().isConflict());
    }
}
