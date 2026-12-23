package com.thesurvey.api.postgres;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.sql.SQLException;

/**
 * One real PostgreSQL server for the whole test run. It needs no Docker and stops with the JVM.
 */
final class TestPostgres {

    static final String USER = "postgres";

    private static final EmbeddedPostgres SERVER = start();

    private TestPostgres() {}

    /** Creates an empty database and returns its JDBC url. */
    static String createDatabase(String name) {
        try (var connection = SERVER.getPostgresDatabase().getConnection();
             var statement = connection.createStatement()) {
            statement.execute("CREATE DATABASE " + name);
            return SERVER.getJdbcUrl(USER, name);
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
    }

    private static EmbeddedPostgres start() {
        try {
            return EmbeddedPostgres.start();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
