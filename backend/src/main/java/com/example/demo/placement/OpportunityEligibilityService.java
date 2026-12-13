package com.example.demo.placement;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.example.demo.programme.Programme;
import com.example.demo.programme.ProgrammeRepository;
import com.example.demo.student.Student;

/** One fail-closed policy for student feed/detail access and application submission. */
@Service
public class OpportunityEligibilityService {

    private final ProgrammeRepository programmeRepository;

    public OpportunityEligibilityService(ProgrammeRepository programmeRepository) {
        this.programmeRepository = programmeRepository;
    }

    public boolean isEligible(Vacancy advert, OpportunityShare share, Student student) {
        if (advert == null || student == null || advert.getDeadline() != null
                && advert.getDeadline().isBefore(LocalDate.now())) {
            return false;
        }
        return share != null && share.getStatus() == OpportunityShare.Status.SHARED
                && matches(share == null ? null : share.getTargetProgrammeIds(), student.getProgrammeId())
                && matches(share == null ? null : share.getTargetDepartmentIds(), student.getDepartmentId())
                && matches(share == null ? null : share.getTargetYearOfStudy(),
                        student.getYearOfStudy() == null ? null : student.getYearOfStudy().longValue())
                && matches(advert.getTargetSchoolIds(), student.getSchoolId())
                && matches(advert.getTargetDepartmentIds(), student.getDepartmentId())
                && matches(advert.getTargetProgrammeIds(), student.getProgrammeId())
                && matches(advert.getTargetYearOfStudy(),
                        student.getYearOfStudy() == null ? null : student.getYearOfStudy().longValue())
                && matchesDegreeLevel(advert.getTargetDegreeLevels(), student)
                // The current student/profile schema has no verified CGPA value.
                // A CGPA threshold therefore fails closed rather than guessing.
                && advert.getMinCgpa() == null;
    }

    private boolean matchesDegreeLevel(String csv, Student student) {
        if (csv == null || csv.isBlank()) return true;
        if (student.getProgrammeId() == null || student.getProgrammeId() > Integer.MAX_VALUE) return false;
        Programme programme = programmeRepository.findById(student.getProgrammeId().intValue()).orElse(null);
        if (programme == null || programme.getProgrammeLevel() == null) return false;
        return Arrays.stream(csv.split(",")).map(String::trim)
                .anyMatch(level -> level.equalsIgnoreCase(programme.getProgrammeLevel()));
    }

    private boolean matches(String csv, Long value) {
        if (csv == null || csv.isBlank()) return true;
        if (value == null) return false;
        Set<String> allowed = Arrays.stream(csv.split(","))
                .map(String::trim).filter(part -> !part.isEmpty()).collect(Collectors.toSet());
        return allowed.contains(value.toString());
    }
}
