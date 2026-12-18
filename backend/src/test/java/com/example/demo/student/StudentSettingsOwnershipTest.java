package com.example.demo.student;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.security.Principal;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.example.demo.auth.UserEntity;
import com.example.demo.auth.UserRepository;
import com.example.demo.controller.StudentController;
import com.example.demo.dto.StudentSettingsDto;

class StudentSettingsOwnershipTest {

    private StudentRepository studentRepository;
    private UserRepository userRepository;
    private StudentSettingRepository studentSettingRepository;
    private StudentController controller;
    private Principal principal;

    @BeforeEach
    void setUp() {
        studentRepository = mock(StudentRepository.class);
        userRepository = mock(UserRepository.class);
        studentSettingRepository = mock(StudentSettingRepository.class);
        controller = new StudentController(
                studentRepository,
                userRepository,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                studentSettingRepository,
                null);
        principal = () -> "alice";

        UserEntity user = mock(UserEntity.class);
        when(user.getId()).thenReturn(99L);
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));

        Student student = mock(Student.class);
        when(student.getId()).thenReturn(7L);
        when(student.getUserId()).thenReturn(99L);
        when(studentRepository.findByUserId(99L)).thenReturn(Optional.of(student));
    }

    @Test
    void readsSettingsByStudentRowId() {
        StudentSetting setting = new StudentSetting();
        setting.setStudentId(7L);
        setting.setDarkMode(true);
        when(studentSettingRepository.findByStudentId(7L)).thenReturn(setting);

        var response = controller.getMySettings(principal);

        assertTrue(response.getStatusCode().is2xxSuccessful());
        assertEquals(true, ((StudentSettingsDto) response.getBody()).getDarkMode());
        verify(studentSettingRepository).findByStudentId(7L);
        verify(studentSettingRepository, never()).findByStudentId(99L);
    }

    @Test
    void writesSettingsByStudentRowId() {
        StudentSetting setting = new StudentSetting();
        setting.setStudentId(7L);
        when(studentSettingRepository.findByStudentId(7L)).thenReturn(setting);
        when(studentSettingRepository.save(any(StudentSetting.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        StudentSettingsDto dto = new StudentSettingsDto();
        dto.setDarkMode(false);
        dto.setLanguage("fr");
        var response = controller.updateMySettings(dto, principal);

        assertTrue(response.getStatusCode().is2xxSuccessful());
        ArgumentCaptor<StudentSetting> captor = ArgumentCaptor.forClass(StudentSetting.class);
        verify(studentSettingRepository).save(captor.capture());
        assertEquals(7L, captor.getValue().getStudentId());
        assertEquals(false, captor.getValue().getDarkMode());
        assertEquals("fr", captor.getValue().getLanguage());
        verify(studentSettingRepository, never()).findByStudentId(99L);
    }
}
