package com.thesurvey.api.postgres;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.thesurvey.api.dto.request.user.UserRegisterRequestDto;
import com.thesurvey.api.service.AuthenticationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/**
 * Runs against a real PostgreSQL with the Flyway schema. Tests share one database and commit for real,
 * so each test registers its own users.
 */
@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc
abstract class PostgresTest {

    static final int INITIAL_POINT = 50;

    private static final String URL = TestPostgres.createDatabase("survey_test");

    @Autowired
    MockMvc mockMvc;

    @Autowired
    ObjectMapper objectMapper;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AuthenticationService authenticationService;

    @DynamicPropertySource
    static void usePostgres(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> URL);
        registry.add("spring.datasource.username", () -> TestPostgres.USER);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.jpa.database-platform", () -> "org.hibernate.dialect.PostgreSQLDialect");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("spring.jpa.open-in-view", () -> false);
        registry.add("spring.flyway.enabled", () -> true);
    }

    long register(String name) {
        return authenticationService.register(UserRegisterRequestDto.builder()
            .name(name)
            .email(name + "@test.com")
            .password("Password40@")
            .phoneNumber("01012345678")
            .build()).getUserId();
    }

    /** A survey that has just started, with one single choice question: costs 2 points, rewards 1. */
    JsonNode createSurvey(String author, String... certificationTypes) throws Exception {
        Response response = send(author, HttpMethod.POST, "/surveys", surveyBody(now(), certificationTypes));
        assertThat(response.status).as(response.body).isEqualTo(200);
        return response.json();
    }

    JsonNode createSurveyStartingTomorrow(String author) throws Exception {
        Response response = send(author, HttpMethod.POST, "/surveys", surveyBody(now().plusDays(1)));
        assertThat(response.status).as(response.body).isEqualTo(200);
        return response.json();
    }

    Map<String, Object> surveyBody(LocalDateTime startedDate, String... certificationTypes) {
        return Map.of(
            "title", "title",
            "description", "description",
            "startedDate", format(startedDate),
            "endedDate", format(startedDate.plusDays(1)),
            "certificationTypes", List.of(certificationTypes),
            "questions", List.of(Map.of(
                "title", "question",
                "description", "description",
                "questionType", "SINGLE_CHOICE",
                "questionNo", 1,
                "isRequired", true,
                "questionOptions", List.of(
                    Map.of("option", "A", "description", "a"),
                    Map.of("option", "B", "description", "b")))));
    }

    Response answer(String name, JsonNode survey) throws Exception {
        JsonNode question = survey.get("questions").get(0);
        return send(name, HttpMethod.POST, "/surveys/submit", Map.of(
            "surveyId", survey.get("surveyId").asLong(),
            "answers", List.of(Map.of(
                "questionBankId", question.get("questionBankId").asLong(),
                "questionType", "SINGLE_CHOICE",
                "isRequired", true,
                "singleChoice", question.get("questionOptions").get(0).get("questionOptionId").asLong()))));
    }

    Response send(String name, HttpMethod method, String path, Object body) throws Exception {
        var request = request(method, path).with(user(name));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
        }
        var response = mockMvc.perform(request).andReturn().getResponse();
        return new Response(response.getStatus(), response.getContentAsString(StandardCharsets.UTF_8));
    }

    /** Runs all tasks at the same moment and returns their results. */
    <T> List<T> allAtOnce(List<Callable<T>> tasks) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(tasks.size());
        CyclicBarrier barrier = new CyclicBarrier(tasks.size());
        try {
            List<Future<T>> futures = new ArrayList<>();
            for (Callable<T> task : tasks) {
                futures.add(executor.submit(() -> {
                    barrier.await();
                    return task.call();
                }));
            }
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) {
                results.add(future.get());
            }
            return results;
        } finally {
            executor.shutdownNow();
        }
    }

    void certify(long userId, int certificationType) {
        jdbc.update("INSERT INTO user_certification (certification_type, user_id, certification_date, expiration_date) "
            + "VALUES (?, ?, now(), now() + interval '1 year')", certificationType, userId);
    }

    /** Moves the survey into the past, so that it ended a day ago. */
    void end(long surveyId) {
        jdbc.update("UPDATE survey SET started_date = started_date - interval '3 days', "
            + "ended_date = ended_date - interval '3 days' WHERE survey_id = ?", surveyId);
    }

    int point(String name) {
        return jdbc.queryForObject("SELECT point FROM users WHERE name = ?", Integer.class, name);
    }

    int pointHistorySum(String name) {
        return jdbc.queryForObject("SELECT COALESCE(SUM(operand_point), 0) FROM point_history "
            + "JOIN users USING (user_id) WHERE name = ?", Integer.class, name);
    }

    int count(String tableAndCondition, Object... args) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + tableAndCondition, Integer.class, args);
    }

    static LocalDateTime now() {
        return LocalDateTime.now(ZoneId.of("Asia/Seoul"));
    }

    static String format(LocalDateTime dateTime) {
        return DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss").format(dateTime);
    }

    static Map<String, Object> body(Object... keysAndValues) {
        Map<String, Object> body = new HashMap<>();
        for (int i = 0; i < keysAndValues.length; i += 2) {
            body.put((String) keysAndValues[i], keysAndValues[i + 1]);
        }
        return body;
    }

    class Response {

        final int status;
        final String body;

        Response(int status, String body) {
            this.status = status;
            this.body = body;
        }

        JsonNode json() throws Exception {
            return objectMapper.readTree(body);
        }
    }
}
