package com.thesurvey.api.service;

import com.thesurvey.api.domain.Survey;
import com.thesurvey.api.domain.User;
import com.thesurvey.api.dto.request.survey.SurveyRequestDto;
import com.thesurvey.api.dto.response.survey.SurveyResponseDto;
import com.thesurvey.api.exception.ErrorMessage;
import com.thesurvey.api.exception.mapper.BadRequestExceptionMapper;
import com.thesurvey.api.exception.mapper.NotFoundExceptionMapper;
import com.thesurvey.api.repository.SurveyRepository;
import com.thesurvey.api.repository.UserRepository;
import com.thesurvey.api.service.mapper.SurveyMapper;
import com.thesurvey.api.util.PointUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;

@Service
@RequiredArgsConstructor
public class SurveyTransactionService {

    private final PointService pointService;
    private final SurveyRepository surveyRepository;
    private final QuestionService questionService;
    private final SurveyMapper surveyMapper;
    private final UserRepository userRepository;

    /**
     * Locks the author first, so that surveys created at the same time are checked one after another.
     * That needs READ COMMITTED (the default): each check has to see the survey that was just committed.
     */
    @Transactional
    @CacheEvict(value = "surveyListCache", allEntries = true)
    public SurveyResponseDto createSurveyTransactional(SurveyRequestDto surveyRequestDto, User user) {
        String userName = user.getName();
        User lockedUser = userRepository.findByUserIdForUpdate(user.getUserId())
                .orElseThrow(() -> new NotFoundExceptionMapper(ErrorMessage.USER_NAME_NOT_FOUND, userName));
        validateSurveyDates(surveyRequestDto);
        validateRecentSurveyCreation(lockedUser);

        int surveyCreatePoints = surveyRequestDto.getQuestions().stream()
                .mapToInt(questionRequestDto -> PointUtil.calculateSurveyCreatePoints(questionRequestDto.getQuestionType()))
                .sum();
        pointService.changePoint(lockedUser, -surveyCreatePoints);
        Survey survey = surveyRepository.save(surveyMapper.toSurvey(surveyRequestDto, lockedUser.getUserId()));
        questionService.createQuestion(surveyRequestDto.getQuestions(), survey);
        return surveyMapper.toSurveyResponseDto(survey, lockedUser.getUserId());
    }

    private void validateSurveyDates(SurveyRequestDto surveyRequestDto) {
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Seoul"));

        // Validate that the survey's start date is not more than 5 seconds in the past.
        if (surveyRequestDto.getStartedDate().isBefore(now.minusSeconds(5))) {
            throw new BadRequestExceptionMapper(ErrorMessage.STARTEDDATE_ISBEFORE_CURRENTDATE);
        }

        // Validate that the survey's start date is not after its end date.
        if (surveyRequestDto.getStartedDate().isAfter(surveyRequestDto.getEndedDate())) {
            throw new BadRequestExceptionMapper(ErrorMessage.STARTEDDATE_ISAFTER_ENDEDDATE);
        }
    }

    private void validateRecentSurveyCreation(User user) {
        LocalDateTime thirtySecondsAgo = LocalDateTime.now(ZoneId.of("Asia/Seoul")).minusSeconds(30);
        surveyRepository.findFirstByAuthorIdOrderByCreatedDateDesc(user.getUserId())
                .filter(latest -> latest.getCreatedDate().isAfter(thirtySecondsAgo))
                .ifPresent(latest -> {
                    throw new BadRequestExceptionMapper(ErrorMessage.USER_CREATE_SURVEY_RECENT);
                });
    }

}
