package com.thesurvey.api.postgres;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class CertificationTest extends PostgresTest {

    private static final int GOOGLE = 3;

    @Test
    void openingTheSurveyByItsAuthorDoesNotOpenItForUncertifiedUsers() throws Exception {
        register("cacheAuthor");
        register("cacheUncertified");
        certify(register("cacheCertified"), GOOGLE);
        String path = "/surveys/" + createSurvey("cacheAuthor", "GOOGLE").get("surveyId").asLong();

        assertThat(send("cacheAuthor", HttpMethod.GET, path, null).status).isEqualTo(200);

        assertThat(send("cacheUncertified", HttpMethod.GET, path, null).status).isEqualTo(401);
        assertThat(send("cacheCertified", HttpMethod.GET, path, null).status).isEqualTo(200);
    }

    @Test
    void answeredSurveyCannotBeOpenedAgainEvenWhenItIsCached() throws Exception {
        register("againAuthor");
        register("againUser");
        JsonNode survey = createSurvey("againAuthor");
        String path = "/surveys/" + survey.get("surveyId").asLong();
        assertThat(send("againUser", HttpMethod.GET, path, null).status).isEqualTo(200);
        assertThat(answer("againUser", survey).status).isEqualTo(200);

        assertThat(send("againUser", HttpMethod.GET, path, null).status).isEqualTo(403);
    }

    @Test
    void userCannotCertifyThemselves() throws Exception {
        long userId = register("selfCertified");

        Response response = send("selfCertified", HttpMethod.PATCH, "/users/profile/certifications",
            certifications(false, true));

        assertThat(response.status).isEqualTo(403);
        assertThat(count("user_certification WHERE user_id = ?", userId)).isZero();
    }

    @Test
    void sendingBackCertificationsTheUserAlreadyHasIsNotAnError() throws Exception {
        long userId = register("keepsGoogle");
        certify(userId, GOOGLE);

        Response response = send("keepsGoogle", HttpMethod.PATCH, "/users/profile/certifications",
            certifications(true, false));

        assertThat(response.status).isEqualTo(200);
        assertThat(count("user_certification WHERE user_id = ?", userId)).isEqualTo(1);
    }

    private Map<String, Object> certifications(boolean google, boolean identityCard) {
        return Map.of(
            "isKakaoCertificated", false,
            "isNaverCertificated", false,
            "isGoogleCertificated", google,
            "isWebMailCertificated", false,
            "isDriverLicenseCertificated", false,
            "isIdentityCardCertificated", identityCard);
    }
}
