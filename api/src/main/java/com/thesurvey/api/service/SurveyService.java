package com.thesurvey.api.service;

import com.thesurvey.api.domain.*;
import com.thesurvey.api.domain.EnumTypeEntity.QuestionType;
import com.thesurvey.api.dto.request.survey.SurveyRequestDto;
import com.thesurvey.api.dto.request.survey.SurveyUpdateRequestDto;
import com.thesurvey.api.dto.response.question.QuestionBankAnswerDto;
import com.thesurvey.api.dto.response.question.QuestionOptionAnswerDto;
import com.thesurvey.api.dto.response.survey.SurveyListPageDto;
import com.thesurvey.api.dto.response.survey.SurveyPageDto;
import com.thesurvey.api.dto.response.survey.SurveyResponseDto;
import com.thesurvey.api.dto.response.user.UserSurveyResultDto;
import com.thesurvey.api.dto.response.user.UserSurveyTitleDto;
import com.thesurvey.api.exception.ErrorMessage;
import com.thesurvey.api.exception.mapper.BadRequestExceptionMapper;
import com.thesurvey.api.exception.mapper.ForbiddenRequestExceptionMapper;
import com.thesurvey.api.exception.mapper.NotFoundExceptionMapper;
import com.thesurvey.api.repository.AnsweredQuestionRepository;
import com.thesurvey.api.repository.QuestionBankRepository;
import com.thesurvey.api.repository.SurveyRepository;
import com.thesurvey.api.repository.UserRepository;
import com.thesurvey.api.service.mapper.QuestionBankMapper;
import com.thesurvey.api.service.mapper.QuestionOptionMapper;
import com.thesurvey.api.service.mapper.SurveyMapper;
import com.thesurvey.api.util.PointUtil;
import com.thesurvey.api.util.StringUtil;
import com.thesurvey.api.util.UserUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SurveyService {

    private final SurveyRepository surveyRepository;

    private final SurveyMapper surveyMapper;

    private final QuestionService questionService;

    private final QuestionOptionService questionOptionService;

    private final ParticipationService participationService;

    private final SurveyContentService surveyContentService;

    private final AnsweredQuestionService answeredQuestionService;

    private final QuestionOptionMapper questionOptionMapper;

    private final QuestionBankMapper questionBankMapper;

    private final PointService pointService;

    private final AnsweredQuestionRepository answeredQuestionRepository;

    private final UserRepository userRepository;

    private final QuestionBankRepository questionBankRepository;

    private final SurveyTransactionService surveyTransactionService;

    private final UserUtil userUtil;

    private final CacheManager cacheManager;

    private static final int PAGE_SIZE = 8;

    @Transactional(readOnly = true)
    @Cacheable(value = "surveyListCache", key = "#page")
    public SurveyListPageDto getAllSurvey(int page) {
        // page starts from 1
        if (page < 1) {
            throw new BadRequestExceptionMapper(ErrorMessage.INVALID_REQUEST);
        }

        Page<Survey> surveyPage = surveyRepository.findAllInDescendingOrder(
                now(), PageRequest.of(page - 1, PAGE_SIZE));
        if (surveyPage.getTotalElements() != 0 && surveyPage.getTotalPages() < page) {
            throw new NotFoundExceptionMapper(ErrorMessage.PAGE_NOT_FOUND);
        }

        List<SurveyPageDto> surveyPageDtoList = surveyPage.getContent().stream()
                .map(surveyMapper::toSurveyPageDto).collect(Collectors.toList());
        return surveyMapper.toSurveyListPageDto(surveyPageDtoList, surveyPage);
    }

    /**
     * Who may open the survey is checked on every request. Only the content comes from the cache.
     */
    @Transactional(readOnly = true)
    public SurveyResponseDto getSurveyBySurveyIdWithRelatedQuestion(Long surveyId) {
        Survey survey = getSurveyFromSurveyId(surveyId);
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        Long userId = userUtil.getUserIdFromAuthentication(authentication);

        // validate if the user has completed the necessary certifications for the survey
        if (!survey.getAuthorId().equals(userId)) {
            answeredQuestionService.validateUserCompletedCertification(survey.getCertificationTypes(), userId);
        }

        // validate if a user has already responded to the survey
        if (answeredQuestionRepository.existsByUserIdAndSurveyId(userId, surveyId)) {
            throw new ForbiddenRequestExceptionMapper(ErrorMessage.ANSWER_ALREADY_SUBMITTED);
        }

        return surveyContentService.getContent(surveyId);
    }

    @Transactional(readOnly = true)
    public List<UserSurveyTitleDto> getUserCreatedSurveys(Authentication authentication) {
        Long authorId = userUtil.getUserIdFromAuthentication(authentication);
        List<Survey> surveys = surveyRepository.findUserCreatedSurveysByAuthorID(authorId);
        return surveys.stream()
                .map(survey -> new UserSurveyTitleDto(survey.getSurveyId(), survey.getTitle()))
                .collect(Collectors.toList());
    }

    /**
     * Returns survey results and the answers created by the user.
     *
     * @param surveyId the ID of survey to get result
     * @return {@link UserSurveyResultDto}
     */
    @Transactional(readOnly = true)
    public UserSurveyResultDto getUserCreatedSurveyResult(Long surveyId) {
        Survey survey = getSurveyFromSurveyId(surveyId);

        // validate survey author from current user

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        validateSurveyAuthor(userUtil.getUserIdFromAuthentication(authentication),
                survey.getAuthorId());

        // validate if the survey has not yet started
        if (survey.getStartedDate().isAfter(LocalDateTime.now(ZoneId.of("Asia/Seoul")))) {
            throw new BadRequestExceptionMapper(ErrorMessage.SURVEY_NOT_STARTED);
        }

        List<QuestionBank> questionBanks = questionService.getAllQuestionBankBySurveyId(surveyId);

        List<QuestionBankAnswerDto> questionBankAnswerDtoList = getQuestionBankAnswerDtoList(questionBanks);

        return surveyMapper.toUserSurveyResultDto(survey, questionBankAnswerDtoList);
    }

//    @Lockable(key = "createSurveyLock")
    public SurveyResponseDto createSurvey(SurveyRequestDto surveyRequestDto) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        User user = userUtil.getUserFromAuthentication(authentication);
        return surveyTransactionService.createSurveyTransactional(surveyRequestDto, user);
    }

    @Transactional
    @CacheEvict(value = {"surveyListCache", "surveyCache"}, allEntries = true)
    public void deleteSurvey(Authentication authentication, Long surveyId) {
        User user = userUtil.getUserFromAuthentication(authentication);
        Long userId = user.getUserId();
        String userName = user.getName();
        user = userRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new NotFoundExceptionMapper(ErrorMessage.USER_NAME_NOT_FOUND, userName));
        Survey survey = getSurveyFromSurveyId(surveyId);

        // validate survey author from current user
        validateSurveyAuthor(user.getUserId(), survey.getAuthorId());

        // validate for attempts to delete a started survey.
        LocalDateTime now = now();
        if (survey.isStarted(now) && !survey.isEnded(now)) {
            throw new BadRequestExceptionMapper(ErrorMessage.SURVEY_ALREADY_STARTED);
        }

        // Refund only while nobody could have answered yet.
        if (!survey.isStarted(now)) {
            int surveyCreatePoints = questionBankRepository.findAllBySurveyId(surveyId).stream()
                    .mapToInt(questionBank -> PointUtil.calculateSurveyCreatePoints(questionBank.getQuestionType()))
                    .sum();
            pointService.changePoint(user, surveyCreatePoints);
        }

        deleteWithAnswers(survey);
    }

    /**
     * Called when the author leaves. Results collected so far are kept: running surveys end now,
     * and surveys that have not started are deleted.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void closeSurveysOfAuthor(Long authorId) {
        LocalDateTime now = now();
        surveyRepository.findAllByAuthorIdAndStartedDateAfter(authorId, now).forEach(this::deleteWithAnswers);
        surveyRepository.endRunningSurveys(authorId, now);
    }

    private void deleteWithAnswers(Survey survey) {
        Long surveyId = survey.getSurveyId();
        answeredQuestionService.deleteAnswer(surveyId);
        participationService.deleteParticipation(surveyId);
        questionService.deleteQuestion(surveyId);
        surveyRepository.delete(survey);
    }

    @Transactional
    public SurveyResponseDto updateSurvey(SurveyUpdateRequestDto surveyUpdateRequestDto) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        Long userId = userUtil.getUserIdFromAuthentication(authentication);
        Long surveyId = surveyUpdateRequestDto.getSurveyId();
        Survey survey = getSurveyFromSurveyId(surveyId);

        // validate survey author from current user
        validateSurveyAuthor(userId, survey.getAuthorId());

        // validate survey request dto
        validateUpdateSurvey(survey, surveyUpdateRequestDto);

        // Only the fields that were sent are changed.
        if (surveyUpdateRequestDto.getTitle() != null) {
            survey.changeTitle(StringUtil.trim(surveyUpdateRequestDto.getTitle()));
        }

        if (surveyUpdateRequestDto.getDescription() != null) {
            survey.changeDescription(StringUtil.trim(surveyUpdateRequestDto.getDescription()));
        }

        if (surveyUpdateRequestDto.getStartedDate() != null) {
            survey.changeStartedDate(surveyUpdateRequestDto.getStartedDate());
        }

        if (surveyUpdateRequestDto.getEndedDate() != null) {
            survey.changeEndedDate(surveyUpdateRequestDto.getEndedDate());
        }

        if (surveyUpdateRequestDto.getQuestions() != null) {
            questionService.updateQuestion(surveyId, surveyUpdateRequestDto.getQuestions());
        }

        // 수정된 설문이 속한 페이지만 무효화 (전체 무효화 방지)
        long newerCount = surveyRepository.countActiveSurveysNewerThan(surveyId, now());
        int pageNumber = (int) (newerCount / PAGE_SIZE) + 1;
        org.springframework.cache.Cache surveyListCache = cacheManager.getCache("surveyListCache");
        if (surveyListCache != null) {
            surveyListCache.evict(pageNumber);
        }
        // 단건 캐시도 무효화
        org.springframework.cache.Cache surveyCache = cacheManager.getCache("surveyCache");
        if (surveyCache != null) {
            surveyCache.evict(surveyId);
        }

        return surveyMapper.toSurveyResponseDto(survey, userId);
    }

    public void validateUpdateSurvey(Survey survey, SurveyUpdateRequestDto surveyUpdateRequestDto) {
        // validate for attempts to modify ended survey.
        if (survey.getEndedDate().isBefore(LocalDateTime.now(ZoneId.of("Asia/Seoul")))) {
            throw new BadRequestExceptionMapper(ErrorMessage.SURVEY_ALREADY_ENDED);
        }

        // validate for when to modify a survey that has already been started.
        if (survey.getStartedDate()
                .isBefore(LocalDateTime.now(ZoneId.of("Asia/Seoul")).minusSeconds(5))) {
            throw new BadRequestExceptionMapper(ErrorMessage.SURVEY_ALREADY_STARTED);
        }

        LocalDateTime newStartedDate = surveyUpdateRequestDto.getStartedDate();
        LocalDateTime startedDate = newStartedDate != null ? newStartedDate : survey.getStartedDate();
        LocalDateTime endedDate = surveyUpdateRequestDto.getEndedDate() != null
                ? surveyUpdateRequestDto.getEndedDate() : survey.getEndedDate();

        // validate for when the start time of the survey is set after the end time.
        if (endedDate.isBefore(startedDate)) {
            throw new BadRequestExceptionMapper(ErrorMessage.STARTEDDATE_ISAFTER_ENDEDDATE);
        }

        // `startedDate` is only allowed to be within 5 seconds from now or later.
        if (newStartedDate != null && newStartedDate.isBefore(now().minusSeconds(5))) {
            throw new BadRequestExceptionMapper(ErrorMessage.STARTEDDATE_ISBEFORE_CURRENTDATE);
        }

    }

    private void validateSurveyAuthor(Long userId, Long authorId) {
        if (!userId.equals(authorId)) {
            throw new ForbiddenRequestExceptionMapper(ErrorMessage.AUTHOR_NOT_MATCHING);
        }
    }

    private static LocalDateTime now() {
        return LocalDateTime.now(ZoneId.of("Asia/Seoul"));
    }

    private Survey getSurveyFromSurveyId(Long surveyId) {
        return surveyRepository.findBySurveyId(surveyId)
                .orElseThrow(() -> new NotFoundExceptionMapper(ErrorMessage.SURVEY_NOT_FOUND));
    }

    private List<QuestionBankAnswerDto> getQuestionBankAnswerDtoList(List<QuestionBank> questionBankList) {
        List<QuestionBankAnswerDto> questionBankAnswerDtoList = new ArrayList<>();
        for (QuestionBank questionBank : questionBankList) {
            QuestionType questionType = questionBank.getQuestionType();
            Long questionBankId = questionBank.getQuestionBankId();
            Integer questionNo = questionService.getQuestionNoByQuestionBankId(
                    questionBank.getQuestionBankId());
            List<AnsweredQuestion> answeredQuestionList = answeredQuestionService.getAnswerQuestionByQuestionBankId(
                    questionBank.getQuestionBankId());

            List<QuestionOptionAnswerDto> questionOptionAnswerDtoList = new ArrayList<>();
            List<String> shortLongAnswerList = new ArrayList<>();

            if (questionType == QuestionType.SINGLE_CHOICE || questionType == QuestionType.MULTIPLE_CHOICES) {
                questionOptionAnswerDtoList = getQuestionOptionAnswerDtoList(questionBankId,
                        questionType);
            } else if (questionType == QuestionType.SHORT_ANSWER || questionType == QuestionType.LONG_ANSWER) {
                shortLongAnswerList = getShortLongAnswerList(questionType, answeredQuestionList);
            }

            questionBankAnswerDtoList.add(questionBankMapper.toQuestionBankAnswerDto(questionBank,
                    questionNo, shortLongAnswerList, questionOptionAnswerDtoList));
        }

        return questionBankAnswerDtoList;
    }

    /**
     * Returns a list of {@link QuestionOptionAnswerDto} containing the answer data
     * for a given {@code Long questionBankId} and {@code QuestionType questionType}.
     *
     * @param questionBankId the ID of the question bank for which to retrieve answer data
     * @param questionType  the type of question for which to retrieve answer data,
     * either {@code QuestionType.SINGLE_CHOICE} or {@code QuestionType.MULTIPLE_CHOICES}
     * @return {@code List<QuestionOptionAnswerDto>}
     */
    private List<QuestionOptionAnswerDto> getQuestionOptionAnswerDtoList(Long questionBankId,
                                                                         QuestionType questionType) {
        List<Long[]> answeredChoiceList = new ArrayList<>();
        if (questionType == QuestionType.SINGLE_CHOICE) {
            answeredChoiceList = answeredQuestionService.getSingleChoiceResult(
                    questionBankId);
        } else if (questionType == QuestionType.MULTIPLE_CHOICES) {
            answeredChoiceList = answeredQuestionService.getMultipleChoiceResult(
                    questionBankId);
        }

        return answeredChoiceList.stream()
                .map(answeredChoiceResult -> {
                    Long questionOptionId = answeredChoiceResult[0];
                    Long totalResponseCount = answeredChoiceResult[1];
                    String option = questionOptionService.getOptionByQuestionOptionId(questionOptionId);
                    return questionOptionMapper.toQuestionOptionAnswerDto(questionOptionId, option, totalResponseCount);
                })
                .collect(Collectors.toList());

    }

    /**
     * Returns a list of short or long answer strings
     * based on the provided {@code QuestionType questionType} and
     * {@code List<AnsweredQuestion>answeredQuestionList}.
     *
     * @param questionType the type of question for which to retrieve answer data,
     * either {@code QuestionType.SHORT_ANSWER} or {@code QuestionType.LONG_ANSWER}
     * @param answeredQuestionList a list of {@code AnsweredQuestion}
     * @return {@code List<String>}
     */
    private List<String> getShortLongAnswerList(QuestionType questionType,
                                                List<AnsweredQuestion> answeredQuestionList) {

        List<String> shortLongAnswerList = new ArrayList<>();
        if (questionType == QuestionType.SHORT_ANSWER) {
            shortLongAnswerList = getShortAnswerList(answeredQuestionList);
        } else if (questionType == QuestionType.LONG_ANSWER) {
            shortLongAnswerList = getLongAnswerList(answeredQuestionList);
        }

        return shortLongAnswerList;
    }

    private List<String> getShortAnswerList(List<AnsweredQuestion> answeredQuestionList) {
        return answeredQuestionList.stream()
                .map(AnsweredQuestion::getShortAnswer)
                .collect(Collectors.toList());
    }

    private List<String> getLongAnswerList(List<AnsweredQuestion> answeredQuestionList) {
        return answeredQuestionList.stream()
                .map(AnsweredQuestion::getLongAnswer)
                .collect(Collectors.toList());
    }

}
