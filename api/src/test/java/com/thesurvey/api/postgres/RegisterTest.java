package com.thesurvey.api.postgres;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.function.IntFunction;

import static org.assertj.core.api.Assertions.assertThat;

class RegisterTest extends PostgresTest {

    private static final int REQUESTS = 10;

    @Test
    void registeringTheSameEmailAtOnceCreatesOneUser() throws Exception {
        List<Response> responses = registerAtOnce(i -> "sameEmail" + i, i -> "sameEmail@test.com");

        assertOneCreated(responses, "이미 사용 중인 이메일입니다.");
        assertThat(count("users WHERE email = 'sameEmail@test.com'")).isEqualTo(1);
        assertThat(count("point_history JOIN users USING (user_id) WHERE email = 'sameEmail@test.com'")).isEqualTo(1);
    }

    @Test
    void registeringTheSameNameAtOnceCreatesOneUser() throws Exception {
        List<Response> responses = registerAtOnce(i -> "sameName", i -> "sameName" + i + "@test.com");

        assertOneCreated(responses, "이미 사용 중인 이름입니다.");
        assertThat(count("users WHERE name = 'sameName'")).isEqualTo(1);
    }

    private List<Response> registerAtOnce(IntFunction<String> name, IntFunction<String> email) throws Exception {
        List<Callable<Response>> requests = new ArrayList<>();
        for (int i = 0; i < REQUESTS; i++) {
            Object body = body("name", name.apply(i), "email", email.apply(i),
                "password", "Password40@", "phoneNumber", "01012345678");
            requests.add(() -> send("anonymous", HttpMethod.POST, "/auth/register", body));
        }
        return allAtOnce(requests);
    }

    private void assertOneCreated(List<Response> responses, String conflictMessage) {
        assertThat(responses).extracting(response -> response.status)
            .containsOnly(200, 409).containsOnlyOnce(200);
        assertThat(responses).filteredOn(response -> response.status == 409)
            .extracting(response -> response.body).containsOnly(conflictMessage);
    }
}
