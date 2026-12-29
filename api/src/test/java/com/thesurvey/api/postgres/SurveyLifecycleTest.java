package com.thesurvey.api.postgres;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SurveyLifecycleTest extends PostgresTest {

    @Test
    void endedSurveyWithAnswersIsDeletedWithoutRefund() throws Exception {
        register("endedAuthor");
        register("endedUser");
        JsonNode survey = createSurvey("endedAuthor");
        long surveyId = survey.get("surveyId").asLong();
        assertThat(answer("endedUser", survey).status).isEqualTo(200);
        end(surveyId);

        assertThat(send("endedAuthor", HttpMethod.DELETE, "/surveys/" + surveyId, null).status).isEqualTo(204);

        assertThat(count("survey WHERE survey_id = ?", surveyId)).isZero();
        assertThat(count("answered_question WHERE survey_id = ?", surveyId)).isZero();
        assertThat(point("endedAuthor")).isEqualTo(INITIAL_POINT - 2);
        assertThat(point("endedUser")).isEqualTo(INITIAL_POINT + 1);
    }

    @Test
    void surveyDeletedBeforeItStartsIsRefunded() throws Exception {
        register("earlyAuthor");
        long surveyId = createSurveyStartingTomorrow("earlyAuthor").get("surveyId").asLong();
        assertThat(point("earlyAuthor")).isEqualTo(INITIAL_POINT - 2);

        assertThat(send("earlyAuthor", HttpMethod.DELETE, "/surveys/" + surveyId, null).status).isEqualTo(204);

        assertThat(point("earlyAuthor")).isEqualTo(INITIAL_POINT);
        assertThat(pointHistorySum("earlyAuthor")).isZero();
    }

    @Test
    void deletingTheSameSurveyManyTimesAtOnceRefundsOnce() throws Exception {
        register("refundAuthor");
        long surveyId = createSurveyStartingTomorrow("refundAuthor").get("surveyId").asLong();

        List<Integer> statuses = allAtOnce(Collections.nCopies(5, () ->
            send("refundAuthor", HttpMethod.DELETE, "/surveys/" + surveyId, null).status));

        assertThat(statuses).containsOnly(204, 404).containsOnlyOnce(204);
        assertThat(point("refundAuthor")).isEqualTo(INITIAL_POINT);
    }

    @Test
    void runningSurveyCannotBeDeleted() throws Exception {
        register("runningAuthor");
        long surveyId = createSurvey("runningAuthor").get("surveyId").asLong();

        assertThat(send("runningAuthor", HttpMethod.DELETE, "/surveys/" + surveyId, null).status).isEqualTo(400);
    }

    @Test
    void onlyTheFieldsSentAreUpdated() throws Exception {
        register("partialAuthor");
        JsonNode survey = createSurveyStartingTomorrow("partialAuthor");
        long surveyId = survey.get("surveyId").asLong();
        JsonNode question = survey.get("questions").get(0);

        Response title = send("partialAuthor", HttpMethod.PATCH, "/surveys",
            body("surveyId", surveyId, "title", "new title"));
        assertThat(title.status).isEqualTo(200);
        assertThat(title.json().get("title").asText()).isEqualTo("new title");
        assertThat(title.json().get("description").asText()).isEqualTo("description");
        assertThat(title.json().get("startedDate")).isEqualTo(survey.get("startedDate"));

        String newEnd = format(now().plusDays(5));
        Response endedDate = send("partialAuthor", HttpMethod.PATCH, "/surveys",
            body("surveyId", surveyId, "endedDate", newEnd));
        assertThat(endedDate.status).isEqualTo(200);
        assertThat(endedDate.json().get("endedDate").asText()).isEqualTo(newEnd);

        Response nested = send("partialAuthor", HttpMethod.PATCH, "/surveys",
            body("surveyId", surveyId, "questions", List.of(body(
                "questionBankId", question.get("questionBankId").asLong(),
                "description", "new question description",
                "questionOptions", List.of(body(
                    "optionId", question.get("questionOptions").get(0).get("questionOptionId").asLong(),
                    "option", "new option"))))));
        assertThat(nested.status).isEqualTo(200);
        JsonNode updated = nested.json().get("questions").get(0);
        assertThat(updated.get("title").asText()).isEqualTo("question");
        assertThat(updated.get("description").asText()).isEqualTo("new question description");
        assertThat(updated.get("questionOptions").toString()).contains("new option", "\"a\"");
    }

    @Test
    void aSingleNewDateIsCheckedAgainstTheOtherOneAlreadySaved() throws Exception {
        register("dateAuthor");
        long surveyId = createSurveyStartingTomorrow("dateAuthor").get("surveyId").asLong();

        assertThat(send("dateAuthor", HttpMethod.PATCH, "/surveys",
            body("surveyId", surveyId, "endedDate", format(now().plusHours(12)))).status).isEqualTo(400);
        assertThat(send("dateAuthor", HttpMethod.PATCH, "/surveys",
            body("surveyId", surveyId, "startedDate", format(now().plusDays(9)))).status).isEqualTo(400);
        assertThat(send("dateAuthor", HttpMethod.PATCH, "/surveys",
            body("surveyId", surveyId, "startedDate", format(now().minusHours(1)))).status).isEqualTo(400);
    }

    @Test
    void surveyCannotBeUpdatedFromTheMomentItStarts() throws Exception {
        register("startedAuthor");
        long surveyId = createSurveyStartingTomorrow("startedAuthor").get("surveyId").asLong();
        jdbc.update("UPDATE survey SET started_date = ? WHERE survey_id = ?", now().minusSeconds(1), surveyId);

        Response response = send("startedAuthor", HttpMethod.PATCH, "/surveys",
            body("surveyId", surveyId, "title", "new title"));

        assertThat(response.status).isEqualTo(400);
        assertThat(response.body).isEqualTo("이미 시작된 설문조사입니다.");
        assertThat(count("survey WHERE survey_id = ? AND title = 'title'", surveyId)).isEqualTo(1);
    }

    @Test
    void newStartDateMayStillBeAFewSecondsAgo() throws Exception {
        register("graceAuthor");
        long surveyId = createSurveyStartingTomorrow("graceAuthor").get("surveyId").asLong();

        assertThat(send("graceAuthor", HttpMethod.PATCH, "/surveys",
            body("surveyId", surveyId, "startedDate", format(now().minusSeconds(1)))).status).isEqualTo(200);
    }

    @Test
    void anotherSurveyCannotBeCreatedWithinThirtySeconds() throws Exception {
        long authorId = register("fastAuthor");
        createSurvey("fastAuthor");
        jdbc.update("UPDATE survey SET created_date = created_date - interval '1 hour' WHERE author_id = ?", authorId);
        createSurvey("fastAuthor");

        Response tooSoon = send("fastAuthor", HttpMethod.POST, "/surveys", surveyBody(now()));

        assertThat(tooSoon.status).isEqualTo(400);
        assertThat(tooSoon.body).startsWith("최근에 이미 설문조사를 생성했습니다.");
        assertThat(count("survey WHERE author_id = ?", authorId)).isEqualTo(2);
    }

    /** The server clock may be UTC (it is in Docker and in CI), but every other date is Korean time. */
    @Test
    void creationTimeIsRecordedInKoreanTime() throws Exception {
        register("clockAuthor");
        long surveyId = createSurvey("clockAuthor").get("surveyId").asLong();

        LocalDateTime createdDate = jdbc.queryForObject(
            "SELECT created_date FROM survey WHERE survey_id = ?", LocalDateTime.class, surveyId);

        assertThat(Duration.between(createdDate, now()).abs()).isLessThan(Duration.ofMinutes(1));
    }
}
