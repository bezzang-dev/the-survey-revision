package com.thesurvey.api.service;

import com.thesurvey.api.controller.BaseControllerTest;
import com.thesurvey.api.dto.request.user.UserRegisterRequestDto;
import com.thesurvey.api.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * The other request commits right after the checks of this one: the first checks see nothing,
 * then the unique constraint fails. Runs on H2, whose constraint names differ from PostgreSQL.
 */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:registerConflict;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
@AutoConfigureMockMvc
class RegisterConflictTest extends BaseControllerTest {

    @MockitoSpyBean
    UserRepository userRepository;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void emailTakenAfterTheCheckIsAConflict() throws Exception {
        mockRegister(user("emailOwner", "taken@test.com"), true);
        doReturn(false)
            .doAnswer(call -> userRepository.findByEmail(call.getArgument(0)).isPresent())
            .when(userRepository).existsByEmail(anyString());

        assertConflict(user("emailLate", "taken@test.com"), "이미 사용 중인 이메일입니다.");
    }

    @Test
    void nameTakenAfterTheCheckIsAConflict() throws Exception {
        mockRegister(user("takenName", "nameOwner@test.com"), true);
        doReturn(false)
            .doAnswer(call -> userRepository.findByName(call.getArgument(0)).isPresent())
            .when(userRepository).existsByName(anyString());

        assertConflict(user("takenName", "nameLate@test.com"), "이미 사용 중인 이름입니다.");
    }

    private void assertConflict(UserRegisterRequestDto request, String message) throws Exception {
        int usersBefore = countUsers();

        var response = mockMvc.perform(post("/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(request))).andReturn().getResponse();

        assertThat(response.getStatus()).isEqualTo(409);
        assertThat(response.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(message);
        assertThat(countUsers()).isEqualTo(usersBefore);
    }

    private int countUsers() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class);
    }

    private static UserRegisterRequestDto user(String name, String email) {
        return UserRegisterRequestDto.builder()
            .name(name)
            .email(email)
            .password("Password40@")
            .phoneNumber("01012345678")
            .build();
    }
}
