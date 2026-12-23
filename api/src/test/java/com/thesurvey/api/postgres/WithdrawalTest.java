package com.thesurvey.api.postgres;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import static org.assertj.core.api.Assertions.assertThat;

class WithdrawalTest extends PostgresTest {

    @Test
    void runningSurveyEndsWhenItsAuthorLeaves() throws Exception {
        register("leavingAuthor");
        register("leavingUser");
        JsonNode survey = createSurvey("leavingAuthor");
        long surveyId = survey.get("surveyId").asLong();
        assertThat(listContains("leavingUser", surveyId)).isTrue();

        assertThat(send("leavingAuthor", HttpMethod.DELETE, "/users", null).status).isEqualTo(204);

        assertThat(count("survey WHERE survey_id = ?", surveyId)).isEqualTo(1);
        assertThat(listContains("leavingUser", surveyId)).isFalse();
        Response late = answer("leavingUser", survey);
        assertThat(late.status).isEqualTo(403);
        assertThat(late.body).isEqualTo("이미 종료된 설문조사 입니다.");
    }

    @Test
    void requiredCertificationStaysAfterTheAuthorLeaves() throws Exception {
        register("strictAuthor");
        register("strictUser");
        JsonNode survey = createSurvey("strictAuthor", "GOOGLE");

        assertThat(send("strictAuthor", HttpMethod.DELETE, "/users", null).status).isEqualTo(204);

        assertThat(send("strictUser", HttpMethod.GET, "/surveys/" + survey.get("surveyId").asLong(), null).status)
            .isEqualTo(401);
        assertThat(answer("strictUser", survey).status).isEqualTo(401);
    }

    @Test
    void surveyThatHasNotStartedIsDeletedWithItsAuthor() throws Exception {
        register("futureAuthor");
        long surveyId = createSurveyStartingTomorrow("futureAuthor").get("surveyId").asLong();

        assertThat(send("futureAuthor", HttpMethod.DELETE, "/users", null).status).isEqualTo(204);

        assertThat(count("survey WHERE survey_id = ?", surveyId)).isZero();
        assertThat(count("question WHERE survey_id = ?", surveyId)).isZero();
    }

    @Test
    void answersStayAnonymouslyWhenTheRespondentLeaves() throws Exception {
        register("resultAuthor");
        long respondentId = register("resultUser");
        certify(respondentId, 3);
        JsonNode survey = createSurvey("resultAuthor");
        long surveyId = survey.get("surveyId").asLong();
        assertThat(answer("resultUser", survey).status).isEqualTo(200);

        assertThat(send("resultUser", HttpMethod.DELETE, "/users", null).status).isEqualTo(204);

        JsonNode result = send("resultAuthor", HttpMethod.GET, "/users/surveys/" + surveyId, null).json();
        assertThat(result.at("/results/0/optionAnswers/0/totalResponseCount").asInt()).isEqualTo(1);
        assertThat(count("answered_question WHERE survey_id = ? AND user_id IS NULL", surveyId)).isEqualTo(1);
        for (String table : new String[] {"users", "participation", "point_history", "user_certification"}) {
            assertThat(count(table + " WHERE user_id = ?", respondentId)).as(table).isZero();
        }
    }

    private boolean listContains(String name, long surveyId) throws Exception {
        // Newest first, so a survey created by this test is on the first page.
        for (JsonNode survey : send(name, HttpMethod.GET, "/surveys?page=1", null).json().get("surveys")) {
            if (survey.get("surveyId").asLong() == surveyId) {
                return true;
            }
        }
        return false;
    }
}
