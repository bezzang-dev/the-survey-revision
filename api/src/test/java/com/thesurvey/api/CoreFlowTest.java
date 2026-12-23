package com.thesurvey.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.thesurvey.api.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.util.SerializationUtils;

import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Walks the main user journeys over real HTTP, carrying nothing but the session cookie.
 * Do not inject an authentication here: that is what let a broken login go unnoticed.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
    properties = "spring.datasource.url=jdbc:h2:mem:coreflow;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class CoreFlowTest {

    private static final String PASSWORD = "Password40@";

    @LocalServerPort
    int port;

    @Autowired
    ObjectMapper objectMapper;

    @Autowired
    UserRepository userRepository;

    @Test
    void userCanCreateAnswerAndReadSurvey() throws Exception {
        Browser author = registerAndLogin("flowAuthor");
        Browser respondent = registerAndLogin("flowRespondent");

        Response created = author.send("POST", "/surveys", surveyBody());
        assertThat(created.status).isEqualTo(200);
        long surveyId = created.json().get("surveyId").asLong();

        Response opened = respondent.send("GET", "/surveys/" + surveyId, null);
        assertThat(opened.status).isEqualTo(200);
        JsonNode question = opened.json().get("questions").get(0);

        Response submitted = respondent.send("POST", "/surveys/submit", Map.of(
            "surveyId", surveyId,
            "answers", List.of(Map.of(
                "questionBankId", question.get("questionBankId").asLong(),
                "questionType", "SINGLE_CHOICE",
                "isRequired", true,
                "singleChoice", question.get("questionOptions").get(0).get("questionOptionId").asLong()))));
        assertThat(submitted.status).isEqualTo(200);
        assertThat(submitted.json().get("rewardPoints").asInt()).isEqualTo(1);

        assertThat(author.point()).isEqualTo(48);
        assertThat(respondent.point()).isEqualTo(51);

        Response result = author.send("GET", "/users/surveys/" + surveyId, null);
        assertThat(result.status).isEqualTo(200);
        assertThat(result.json().at("/results/0/optionAnswers/0/totalResponseCount").asInt()).isEqualTo(1);
    }

    @Test
    void logoutEndsTheSessionAndUserCanLoginAgain() throws Exception {
        Browser user = registerAndLogin("flowLogout");
        String oldSession = user.sessionId();

        assertThat(user.send("GET", "/auth/logout", null).status).isEqualTo(200);
        assertThat(user.send("GET", "/users/profile", null).status).isEqualTo(401);

        assertThat(user.login("flowLogout").status).isEqualTo(200);
        assertThat(user.send("GET", "/users/profile", null).status).isEqualTo(200);
        assertThat(user.sessionId()).isNotEqualTo(oldSession);
    }

    @Test
    void userCanLoginFromASecondBrowserWithoutLoggingOut() throws Exception {
        Browser first = registerAndLogin("flowTwoBrowsers");
        Browser second = new Browser();

        assertThat(second.login("flowTwoBrowsers").status).isEqualTo(200);
        assertThat(second.send("GET", "/users/profile", null).status).isEqualTo(200);
        assertThat(first.send("GET", "/users/profile", null).status).isEqualTo(200);
    }

    @Test
    void sessionOfAnotherDeviceEndsWithTheAccountEvenIfTheNameIsTakenAgain() throws Exception {
        Browser first = registerAndLogin("flowLeaver");
        Browser second = new Browser();
        assertThat(second.login("flowLeaver").status).isEqualTo(200);

        assertThat(first.send("DELETE", "/users", null).status).isEqualTo(204);
        assertThat(second.send("GET", "/users/profile", null).status).isEqualTo(401);

        Browser newcomer = new Browser();
        assertThat(newcomer.register("flowLeaver", "flowNewcomer@test.com").status).isEqualTo(200);
        assertThat(newcomer.login("flowNewcomer").status).isEqualTo(200);

        assertThat(second.send("GET", "/users/profile", null).status).isEqualTo(401);
        assertThat(second.send("DELETE", "/users", null).status).isEqualTo(401);
        assertThat(newcomer.send("GET", "/users/profile", null).status).isEqualTo(200);
    }

    @Test
    void loginRenewsAnExistingSessionId() throws Exception {
        Browser user = registerAndLogin("flowFixation");
        String before = user.sessionId();

        assertThat(user.login("flowFixation").status).isEqualTo(200);

        assertThat(user.sessionId()).isNotEqualTo(before);
    }

    @Test
    void rejectedRequestsDoNotOpenASession() throws Exception {
        Browser visitor = new Browser();

        assertThat(visitor.send("GET", "/users/profile", null).status).isEqualTo(401);

        Response wrongPassword = visitor.send("POST", "/auth/login",
            Map.of("email", "nobody@test.com", "password", "wrong"));
        assertThat(wrongPassword.status).isEqualTo(401);
        assertThat(wrongPassword.body).isEqualTo("이메일 혹은 비밀번호가 정확하지 않습니다.");

        assertThat(visitor.sendRaw("POST", "/auth/login", "{broken").status).isEqualTo(400);
        assertThat(visitor.sessionId()).isNull();
    }

    @Test
    void duplicateRegistrationSaysWhichFieldIsTaken() throws Exception {
        Browser user = new Browser();
        assertThat(user.register("flowDuplicate", "flowDuplicate@test.com").status).isEqualTo(200);

        Response sameEmail = user.register("flowOther", "flowDuplicate@test.com");
        assertThat(sameEmail.status).isEqualTo(409);
        assertThat(sameEmail.body).isEqualTo("이미 사용 중인 이메일입니다.");

        Response sameName = user.register("flowDuplicate", "flowOther@test.com");
        assertThat(sameName.status).isEqualTo(409);
        assertThat(sameName.body).isEqualTo("이미 사용 중인 이름입니다.");
    }

    /** Outside of tests the session lives in Redis, which stores it with Java serialization. */
    @Test
    void loggedInUserCanBeStoredInRedisSession() throws Exception {
        registerAndLogin("flowSerialize");
        var user = userRepository.findByEmail("flowSerialize@test.com").orElseThrow();
        var context = new SecurityContextImpl(
            UsernamePasswordAuthenticationToken.authenticated(user, null, user.getAuthorities()));

        @SuppressWarnings("deprecation")
        var restored = (SecurityContextImpl) SerializationUtils.deserialize(SerializationUtils.serialize(context));

        assertThat(restored.getAuthentication().getName()).isEqualTo("flowSerialize");
    }

    private Browser registerAndLogin(String name) throws Exception {
        Browser browser = new Browser();
        assertThat(browser.register(name, name + "@test.com").status).isEqualTo(200);
        assertThat(browser.login(name).status).isEqualTo(200);
        return browser;
    }

    /** Dates are sent the way an HTML {@code datetime-local} input produces them: without seconds. */
    private Map<String, Object> surveyBody() {
        DateTimeFormatter format = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Seoul"));
        return Map.of(
            "title", "title",
            "description", "description",
            "startedDate", DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss").format(now),
            "endedDate", format.format(now.plusDays(1)),
            "certificationTypes", List.of(),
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

    private class Browser {

        private final CookieManager cookies = new CookieManager();
        private final HttpClient client = HttpClient.newBuilder().cookieHandler(cookies).build();

        Response register(String name, String email) throws Exception {
            return send("POST", "/auth/register", Map.of(
                "name", name, "email", email, "password", PASSWORD, "phoneNumber", "01012345678"));
        }

        Response login(String name) throws Exception {
            return send("POST", "/auth/login", Map.of("email", name + "@test.com", "password", PASSWORD));
        }

        int point() throws Exception {
            return send("GET", "/users/profile", null).json().get("point").asInt();
        }

        String sessionId() {
            return cookies.getCookieStore().getCookies().stream()
                .filter(cookie -> cookie.getName().contains("SESSION"))
                .map(HttpCookie::getValue).findFirst().orElse(null);
        }

        Response send(String method, String path, Object body) throws Exception {
            return sendRaw(method, path, body == null ? "" : objectMapper.writeValueAsString(body));
        }

        Response sendRaw(String method, String path, String body) throws Exception {
            HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .method(method, BodyPublishers.ofString(body))
                .build();
            HttpResponse<String> response = client.send(request, BodyHandlers.ofString());
            return new Response(response.statusCode(), response.body());
        }
    }

    private class Response {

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
