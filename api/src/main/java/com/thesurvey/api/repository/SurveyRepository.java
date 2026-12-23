package com.thesurvey.api.repository;

import com.thesurvey.api.domain.Survey;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface SurveyRepository extends JpaRepository<Survey, Long> {

    // Survey dates are Korean time, so "now" is passed in: CURRENT_TIMESTAMP depends on the server's time zone.
    @Query("SELECT s FROM Survey s WHERE s.endedDate > :now ORDER BY s.createdDate DESC")
    Page<Survey> findAllInDescendingOrder(@Param("now") LocalDateTime now, Pageable pageable);

    Optional<Survey> findBySurveyId(Long surveyId);

    @Query("SELECT s FROM Survey s WHERE s.authorId = :authorId ORDER BY s.createdDate DESC")
    List<Survey> findUserCreatedSurveysByAuthorID(@Param("authorId") Long authorId);

    Optional<Survey> findFirstByAuthorIdOrderByCreatedDateDesc(Long authorId);

    List<Survey> findAllByAuthorIdAndStartedDateAfter(Long authorId, LocalDateTime now);

    @Modifying
    @Query("UPDATE Survey s SET s.endedDate = :now WHERE s.authorId = :authorId AND s.startedDate <= :now AND s.endedDate > :now")
    void endRunningSurveys(@Param("authorId") Long authorId, @Param("now") LocalDateTime now);

    @Query("SELECT COUNT(s) FROM Survey s WHERE s.endedDate > :now AND s.createdDate > (SELECT s2.createdDate FROM Survey s2 WHERE s2.surveyId = :surveyId)")
    long countActiveSurveysNewerThan(@Param("surveyId") Long surveyId, @Param("now") LocalDateTime now);

}
