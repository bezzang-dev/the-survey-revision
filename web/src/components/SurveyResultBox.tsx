import React from 'react';

import styled, { DefaultTheme } from 'styled-components';

import { AnsweredQuestionResult } from '../types/response/AnsweredQuestion';
import { SurveyResultResponse } from '../types/response/Survey';

const SurveyResultContainer = styled.section`
  width: 100%;
  border-radius: ${(props) => props.theme.borderRadius};
  background-color: ${(props) => props.theme.colors.opposite};
  color: ${(props) => props.theme.colors.default};
`;

const EmptyText = styled.p`
  margin: 0;
  font-size: clamp(13px, 1.4vw, 15px);
`;

const Summary = styled.div`
  margin-bottom: 12px;
  font-size: clamp(13px, 1.4vw, 15px);
  font-weight: 700;
`;

const QuestionList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const QuestionItem = styled.li`
  border: ${(props) => props.theme.border};
  border-radius: ${(props) => props.theme.borderRadius};
  padding: 12px;
`;

const QuestionTitle = styled.div`
  font-size: clamp(14px, 1.5vw, 16px);
  font-weight: 700;
  margin-bottom: 6px;
`;

const QuestionMeta = styled.div`
  font-size: clamp(12px, 1.3vw, 14px);
  opacity: 0.8;
`;

const AnswerList = styled.ul`
  list-style: none;
  margin: 8px 0;
  padding: 0;
  font-size: clamp(13px, 1.4vw, 15px);
`;

const AnswerItem = styled.li`
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 0;
  border-top: ${(props) => props.theme.border};
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const AnswerCount = styled.span`
  flex-shrink: 0;
  font-weight: 700;
`;

interface QuestionAnswersProps {
  result: AnsweredQuestionResult;
  theme: DefaultTheme;
}

function QuestionAnswers({ result, theme }: QuestionAnswersProps) {
  const { questionType, optionAnswers, textAnswers } = result;

  if (optionAnswers.length === 0 && textAnswers.length === 0) {
    return <QuestionMeta>아직 응답이 없어요.</QuestionMeta>;
  }

  if (optionAnswers.length === 0) {
    return (
      <>
        <QuestionMeta>주관식 답변 {textAnswers.length}건</QuestionMeta>
        <AnswerList>
          {textAnswers.map((answer, index) => (
            // 같은 답변이 여러 번 나올 수 있고 순서가 바뀌지 않는다.
            // eslint-disable-next-line react/no-array-index-key
            <AnswerItem key={index} theme={theme}>
              {answer}
            </AnswerItem>
          ))}
        </AnswerList>
      </>
    );
  }

  const total = optionAnswers.reduce((sum, option) => sum + option.totalResponseCount, 0);

  return (
    <>
      <QuestionMeta>
        {/* 서버는 복수 선택 문항의 응답자 수를 주지 않아 전체 선택 수를 기준으로 계산한다. */}
        {questionType === 'MULTIPLE_CHOICES' ? `복수 선택, 전체 선택 ${total}건 기준` : `응답 ${total}건`}
      </QuestionMeta>
      <AnswerList>
        {optionAnswers.map(({ questionOptionId, option, totalResponseCount }) => (
          <AnswerItem key={questionOptionId} theme={theme}>
            <span>{option}</span>
            <AnswerCount>
              {totalResponseCount}건 ({Math.round((totalResponseCount / total) * 100)}%)
            </AnswerCount>
          </AnswerItem>
        ))}
      </AnswerList>
      <QuestionMeta>응답이 없는 선택지는 표시되지 않아요.</QuestionMeta>
    </>
  );
}

interface SurveyResultProps {
  theme: DefaultTheme;
  surveyResult?: SurveyResultResponse;
  isLoading?: boolean;
  errorText?: string;
}

export default function SurveyResultBox({ theme, surveyResult, isLoading = false, errorText }: SurveyResultProps) {
  if (isLoading) {
    return (
      <SurveyResultContainer theme={theme}>
        <EmptyText>설문 결과를 불러오는 중입니다.</EmptyText>
      </SurveyResultContainer>
    );
  }

  if (errorText) {
    return (
      <SurveyResultContainer theme={theme}>
        <EmptyText>{errorText}</EmptyText>
      </SurveyResultContainer>
    );
  }

  if (!surveyResult) {
    return (
      <SurveyResultContainer theme={theme}>
        <EmptyText>설문을 선택하면 결과 요약을 확인할 수 있습니다.</EmptyText>
      </SurveyResultContainer>
    );
  }

  return (
    <SurveyResultContainer theme={theme}>
      <Summary>{surveyResult.results.length}개의 문항 결과가 있습니다.</Summary>
      <QuestionList>
        {surveyResult.results.map((result) => (
          <QuestionItem key={result.questionBankId} theme={theme}>
            <QuestionTitle>
              Q{result.questionNo}. {result.questionTitle}
            </QuestionTitle>
            <QuestionAnswers result={result} theme={theme} />
          </QuestionItem>
        ))}
      </QuestionList>
    </SurveyResultContainer>
  );
}

SurveyResultBox.defaultProps = {
  surveyResult: undefined,
  isLoading: false,
  errorText: undefined,
};
