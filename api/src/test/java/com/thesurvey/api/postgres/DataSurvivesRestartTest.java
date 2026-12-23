package com.thesurvey.api.postgres;

import com.thesurvey.api.ApiApplication;
import com.thesurvey.api.dto.request.user.UserRegisterRequestDto;
import com.thesurvey.api.repository.UserRepository;
import com.thesurvey.api.service.AuthenticationService;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Starts the server twice on the same database, using the settings of each profile that is run for real.
 */
class DataSurvivesRestartTest {

    @ParameterizedTest
    @ValueSource(strings = {"revision", "dev", "local"})
    void registeredUserIsStillThereAfterRestart(String profile) {
        String url = TestPostgres.createDatabase("restart_" + profile);

        try (ConfigurableApplicationContext firstRun = start(profile, url)) {
            firstRun.getBean(AuthenticationService.class).register(UserRegisterRequestDto.builder()
                .name("survivor")
                .email("survivor@test.com")
                .password("Password40@")
                .phoneNumber("01012345678")
                .build());
        }

        try (ConfigurableApplicationContext secondRun = start(profile, url)) {
            assertThat(secondRun.getBean(UserRepository.class).existsByName("survivor")).isTrue();
        }
    }

    /** The "test" profile only turns Redis off here: the profile under test comes last, so its settings win. */
    private ConfigurableApplicationContext start(String profile, String url) {
        return new SpringApplicationBuilder(ApiApplication.class)
            .profiles("test", profile)
            .run("--server.port=0",
                "--spring.flyway.enabled=true",
                "--spring.datasource.url=" + url,
                "--spring.datasource.username=" + TestPostgres.USER,
                "--spring.datasource.driver-class-name=org.postgresql.Driver");
    }
}
