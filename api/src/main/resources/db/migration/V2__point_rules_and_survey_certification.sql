-- Points can never be missing or negative, whatever the application does.
UPDATE users SET point = 50 WHERE point IS NULL;
UPDATE users SET point = 0 WHERE point < 0;
ALTER TABLE users ALTER COLUMN point SET NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_point_not_negative CHECK (point >= 0);

-- Certifications a survey requires. They used to live in the author's participation rows
-- and disappeared together with the author. No rows means that anyone can answer, like NONE (0) did.
CREATE TABLE survey_certification (
    survey_id          BIGINT   NOT NULL REFERENCES survey,
    certification_type SMALLINT NOT NULL CHECK (certification_type BETWEEN 1 AND 6),
    PRIMARY KEY (survey_id, certification_type)
);

INSERT INTO survey_certification (survey_id, certification_type)
SELECT p.survey_id, p.certification_type
FROM participation p
JOIN survey s ON s.survey_id = p.survey_id AND s.author_id = p.user_id
WHERE NOT EXISTS (
    SELECT 1 FROM participation none
    WHERE none.survey_id = p.survey_id AND none.user_id = p.user_id AND none.certification_type = 0
);
