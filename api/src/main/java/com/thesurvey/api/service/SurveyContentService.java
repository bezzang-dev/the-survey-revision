package com.thesurvey.api.service;

import com.thesurvey.api.domain.Survey;
import com.thesurvey.api.dto.response.survey.SurveyResponseDto;
import com.thesurvey.api.exception.ErrorMessage;
import com.thesurvey.api.exception.mapper.NotFoundExceptionMapper;
import com.thesurvey.api.repository.SurveyRepository;
import com.thesurvey.api.service.mapper.SurveyMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cached survey content, the same for everyone. It does not check who is asking:
 * go through {@link SurveyService#getSurveyBySurveyIdWithRelatedQuestion}.
 */
@Service
@RequiredArgsConstructor
public class SurveyContentService {

    private final SurveyRepository surveyRepository;

    private final SurveyMapper surveyMapper;

    @Transactional(readOnly = true)
    @Cacheable(value = "surveyCache", key = "#surveyId")
    public SurveyResponseDto getContent(Long surveyId) {
        Survey survey = surveyRepository.findBySurveyId(surveyId)
                .orElseThrow(() -> new NotFoundExceptionMapper(ErrorMessage.SURVEY_NOT_FOUND));
        return surveyMapper.toSurveyResponseDto(survey, survey.getAuthorId());
    }
}
