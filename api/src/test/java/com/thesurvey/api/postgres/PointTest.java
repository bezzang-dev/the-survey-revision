package com.thesurvey.api.postgres;

import com.fasterxml.jackson.databind.JsonNode;
import com.thesurvey.api.dto.request.user.UserUpdateRequestDto;
import com.thesurvey.api.repository.UserRepository;
import com.thesurvey.api.service.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;

class PointTest extends PostgresTest {

    @Autowired
    UserService userService;

    @Autowired
    UserRepository userRepository;

    @Autowired
    PlatformTransactionManager transactionManager;

    @Test
    void answeringSixSurveysAtOnceEarnsSixPoints() throws Exception {
        register("sixAnswers");
        List<Callable<Integer>> answers = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            register("sixAuthor" + i);
            JsonNode survey = createSurvey("sixAuthor" + i);
            answers.add(() -> answer("sixAnswers", survey).status);
        }

        assertThat(allAtOnce(answers)).containsOnly(200);

        assertThat(point("sixAnswers")).isEqualTo(INITIAL_POINT + 6);
        assertThat(pointHistorySum("sixAnswers")).isEqualTo(6);
    }

    @Test
    void submittingTheSameAnswerManyTimesAtOnceCountsOnce() throws Exception {
        register("doubleAuthor");
        register("doubleAnswer");
        JsonNode survey = createSurvey("doubleAuthor");

        List<Integer> statuses = allAtOnce(Collections.nCopies(10, () -> answer("doubleAnswer", survey).status));

        assertThat(statuses).containsOnly(200, 403).containsOnlyOnce(200);
        assertThat(point("doubleAnswer")).isEqualTo(INITIAL_POINT + 1);
        assertThat(count("answered_question WHERE survey_id = ?", survey.get("surveyId").asLong())).isEqualTo(1);
    }

    @Test
    void creatingManySurveysAtOnceChargesOnlyForTheOneCreated() throws Exception {
        long authorId = register("manySurveys");

        List<Integer> statuses = allAtOnce(Collections.nCopies(10, () ->
            send("manySurveys", HttpMethod.POST, "/surveys", surveyBody(now())).status));

        assertThat(statuses).containsOnly(200, 400).containsOnlyOnce(200);
        assertThat(count("survey WHERE author_id = ?", authorId)).isEqualTo(1);
        assertThat(point("manySurveys")).isEqualTo(INITIAL_POINT - 2);
        assertThat(pointHistorySum("manySurveys")).isEqualTo(-2);
    }

    @Test
    void savingTheProfileDoesNotUndoPointsEarnedMeanwhile() throws Exception {
        register("profileAuthor");
        register("profileUser");
        JsonNode survey = createSurvey("profileAuthor");
        SecurityContextHolder.getContext().setAuthentication(
            UsernamePasswordAuthenticationToken.authenticated("profileUser", null, List.of()));

        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            // The profile request has read the user, then an answer earns a point before it saves.
            userRepository.findByName("profileUser").orElseThrow();
            assertThat(CompletableFuture.supplyAsync(() -> {
                try {
                    return answer("profileUser", survey).status;
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }).join()).isEqualTo(200);
            userService.updateUserProfile(UserUpdateRequestDto.builder().address("Seoul").build());
        });
        SecurityContextHolder.clearContext();

        assertThat(point("profileUser")).isEqualTo(INITIAL_POINT + 1);
        assertThat(count("users WHERE name = 'profileUser' AND address = 'Seoul'")).isEqualTo(1);
    }

    @Test
    void surveyIsNotCreatedWhenPointsAreShort() throws Exception {
        long authorId = register("poorAuthor");
        jdbc.update("UPDATE users SET point = 1 WHERE user_id = ?", authorId);

        Response response = send("poorAuthor", HttpMethod.POST, "/surveys", surveyBody(now()));

        assertThat(response.status).isEqualTo(400);
        assertThat(response.body).isEqualTo("설문조사 생성에 필요한 포인트가 부족합니다.");
        assertThat(point("poorAuthor")).isEqualTo(1);
        assertThat(count("survey WHERE author_id = ?", authorId)).isZero();
    }
}
