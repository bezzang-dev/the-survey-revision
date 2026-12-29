package com.thesurvey.api.postgres;

import com.fasterxml.jackson.databind.JsonNode;
import com.thesurvey.api.service.mapper.SurveyMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;

/**
 * Building the response is the last step of an update before its transaction commits,
 * so the mapper is where these tests step in.
 */
class SurveyUpdateCacheTest extends PostgresTest {

    @Autowired
    CacheManager cacheManager;

    @MockitoSpyBean
    SurveyMapper surveyMapper;

    @BeforeEach
    void clearCaches() {
        cacheManager.getCacheNames().forEach(name -> cacheManager.getCache(name).clear());
    }

    @Test
    void failedUpdateKeepsTheCachedSurvey() throws Exception {
        register("rollbackAuthor");
        long surveyId = createSurveyStartingTomorrow("rollbackAuthor").get("surveyId").asLong();
        readSurveyAndList("rollbackAuthor", surveyId);
        Object cachedSurvey = cacheManager.getCache("surveyCache").get(surveyId).get();
        Object cachedList = cacheManager.getCache("surveyListCache").get(1).get();
        doThrow(new IllegalStateException("update failed")).when(surveyMapper).toSurveyResponseDto(any(), any());

        assertThatThrownBy(() -> changeTitle("rollbackAuthor", surveyId))
            .hasRootCauseMessage("update failed");

        assertThat(count("survey WHERE survey_id = ? AND title = 'title'", surveyId)).isEqualTo(1);
        assertThat(cacheManager.getCache("surveyCache").get(surveyId)).isNotNull()
            .extracting(value -> value.get()).isSameAs(cachedSurvey);
        assertThat(cacheManager.getCache("surveyListCache").get(1)).isNotNull()
            .extracting(value -> value.get()).isSameAs(cachedList);
    }

    @Test
    void surveyReadJustBeforeTheCommitDoesNotStayInTheCache() throws Exception {
        register("commitAuthor");
        long surveyId = createSurveyStartingTomorrow("commitAuthor").get("surveyId").asLong();
        readSurveyAndList("commitAuthor", surveyId);
        AtomicBoolean firstCall = new AtomicBoolean(true);
        doAnswer(invocation -> {
            if (firstCall.getAndSet(false)) {
                // Another request reads the survey while the update has not been committed.
                CompletableFuture.runAsync(() -> {
                    try {
                        readSurveyAndList("commitAuthor", surveyId);
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                }).join();
            }
            return invocation.callRealMethod();
        }).when(surveyMapper).toSurveyResponseDto(any(), any());

        assertThat(changeTitle("commitAuthor", surveyId).status).isEqualTo(200);

        assertThat(firstCall).isFalse();
        assertThat(send("commitAuthor", HttpMethod.GET, "/surveys/" + surveyId, null).json().get("title").asText())
            .isEqualTo("new title");
        assertThat(titleInList("commitAuthor", surveyId)).isEqualTo("new title");
    }

    private Response changeTitle(String name, long surveyId) throws Exception {
        return send(name, HttpMethod.PATCH, "/surveys", body("surveyId", surveyId, "title", "new title"));
    }

    private void readSurveyAndList(String name, long surveyId) throws Exception {
        assertThat(send(name, HttpMethod.GET, "/surveys/" + surveyId, null).status).isEqualTo(200);
        assertThat(titleInList(name, surveyId)).isEqualTo("title");
    }

    private String titleInList(String name, long surveyId) throws Exception {
        for (JsonNode survey : send(name, HttpMethod.GET, "/surveys?page=1", null).json().get("surveys")) {
            if (survey.get("surveyId").asLong() == surveyId) {
                return survey.get("title").asText();
            }
        }
        return null;
    }
}
