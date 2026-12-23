package com.thesurvey.api.postgres;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class MigrationTest {

    /** A database made by ddl-auto has the V1 tables but no Flyway history. */
    @Test
    void databaseCreatedBeforeFlywayKeepsItsDataAndSurveyConditions() {
        var dataSource = new DriverManagerDataSource(TestPostgres.createDatabase("before_flyway"), TestPostgres.USER, "");
        var jdbc = new JdbcTemplate(dataSource);
        flyway(dataSource).target("1").load().migrate();
        jdbc.execute("DROP TABLE flyway_schema_history");
        jdbc.execute("INSERT INTO users (user_id, name, email, password, phone_number, role, point, created_date, modified_date) "
            + "SELECT id, 'user' || id, id || '@test.com', 'x', '01012345678', 'USER', NULLIF(id, 2), now(), now() "
            + "FROM generate_series(1, 2) id");
        jdbc.execute("INSERT INTO survey (survey_id, author_id, title, description, started_date, ended_date, created_date, modified_date) "
            + "SELECT id, 1, 't', 'd', now(), now(), now(), now() FROM generate_series(10, 11) id");
        // Survey 10 requires GOOGLE (3) and WEBMAIL (4), survey 11 requires NONE (0). User 2 answered both.
        jdbc.execute("INSERT INTO participation (survey_id, user_id, certification_type, participate_date, submitted_date, created_date, modified_date) "
            + "SELECT s, u, c, now(), now(), now(), now() "
            + "FROM (VALUES (10, 1, 3), (10, 1, 4), (11, 1, 0), (10, 2, 3), (10, 2, 4), (11, 2, 0)) p (s, u, c)");

        flyway(dataSource).baselineOnMigrate(true).baselineVersion("1").load().migrate();

        assertThat(jdbc.queryForList("SELECT point FROM users ORDER BY user_id", Integer.class)).isEqualTo(List.of(1, 50));
        assertThat(jdbc.queryForList("SELECT survey_id || ':' || certification_type FROM survey_certification ORDER BY 1", String.class))
            .isEqualTo(List.of("10:3", "10:4"));
    }

    private FluentConfiguration flyway(DriverManagerDataSource dataSource) {
        return Flyway.configure().dataSource(dataSource).locations("classpath:db/migration");
    }
}
