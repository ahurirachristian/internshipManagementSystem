package com.example.demo.student;

import com.example.demo.auth.Role;
import com.example.demo.auth.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@Order(41)
public class StudentSettingDataSeeder implements CommandLineRunner {

    private final StudentSettingRepository studentSettingRepository;
    private final UserRepository userRepository;
    private final StudentRepository studentRepository;

    public StudentSettingDataSeeder(StudentSettingRepository studentSettingRepository,
            UserRepository userRepository,
            StudentRepository studentRepository) {
        this.studentSettingRepository = studentSettingRepository;
        this.userRepository = userRepository;
        this.studentRepository = studentRepository;
    }

    @Override
    public void run(String... args) {
        studentRepository.findAll().stream()
                .filter(student -> userRepository.findById(student.getUserId())
                        .map(user -> user.getRole() == Role.STUDENT)
                        .orElse(false))
                .forEach(student -> {
                    if (studentSettingRepository.findByStudentId(student.getId()) == null) {
                        StudentSetting setting = new StudentSetting();
                        setting.setStudentId(student.getId());
                        setting.setEmailNotifications(Boolean.TRUE);
                        setting.setSmsNotifications(Boolean.TRUE);
                        setting.setDarkMode(Boolean.FALSE);
                        setting.setLanguage("en");
                        studentSettingRepository.save(setting);
                    }
                });
    }
}
