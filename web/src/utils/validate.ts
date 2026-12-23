import { AnsweredQuestion } from '../types/request';
import { QuestionType } from '../types/request/Question';
import { SurveyCreateRequest } from '../types/request/Survey';
import { QuestionBankResponse } from '../types/response/QuestionBank';
import { ValidationErrorMessage, InputCheckResult } from '../types/userInputCheck';

/**
 * Check if input text is empty string.
 *
 * @param {string} text String type text
 * @returns {boolean} Result of checking empty string
 */
export const isEmptyString = (text: string): boolean => {
  return text === '';
};

/**
 * Check if input text is empty string.
 *
 * @param {Array<T>} arr Generic type array
 * @returns {boolean} Result of checking empty list
 */
export const isEmptyArray = <T>(arr: Array<T>): boolean => {
  return arr.length === 0;
};

/**
 * Validate email format.
 *
 * @param {string} email Email text
 * @returns {boolean} Result of validation
 */
export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
  return emailRegex.test(email);
};

export const PASSWORD_RULE =
  '영문 대문자, 소문자, 숫자, 특수문자(~!@#$%^&*()_+=)를 모두 포함한 8~25자여야 해요. 공백은 쓸 수 없어요.';

/**
 * Validate password format. It **should contain** a digit, a lowercase letter, an uppercase letter
 * and a special character, without whitespace.
 * From minimum 8 to maximum 25 characters.
 *
 * This must stay the same as the pattern in `UserRegisterRequestDto` of the API server.
 *
 * @param {string} password Password text
 * @returns {boolean} Result of validation
 */
export const validatePassword = (password: string): boolean => {
  const passwordRegex = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[~!@#$%^&*()_+=])\S{8,25}$/;
  return passwordRegex.test(password);
};

/**
 * Validate phone number format. It **should match** E.164 format.
 * See {@Link https://en.wikipedia.org/wiki/E.164}
 *
 * @param {string} phoneNumber Phone number text
 * @returns {boolean} Result of validation
 */
export const validatePhoneNumber = (phoneNumber: string): boolean => {
  const phoneRegex = /^01(?:0|1|[6-9])(?:\d{3}|\d{4})\d{4}$/;
  return phoneRegex.test(phoneNumber);
};

/**
 * Validate start date is same or later than current date
 *
 * @param {Date} startDate Start date
 * @param {Date} currentDate Current date
 * @returns {boolean} Result of validation
 */
export const validateStartDate = (startDate: Date, currentDate: Date): boolean => {
  const dateDiff = startDate.getTime() - currentDate.getTime();

  if (dateDiff < 0) return false;

  return true;
};

/**
 * Validate end date is least 1 minute later than start date
 *
 * @param {Date} startDate Start date
 * @param {Date} endDate End date
 * @param {number} minPeriod Minimum survey period by minutes
 * @returns {boolean} Result of validation
 */
export const validateEndDate = (startDate: Date, endDate: Date, minPeriod: number): boolean => {
  const dateDiff = endDate.getTime() - startDate.getTime();

  if (dateDiff <= 0) return false;

  if (dateDiff < 60000 * minPeriod) return false;

  return true;
};

/**
 * Validate survey data
 * 1) Check all inputs are filled
 * 2) Validate start date
 * 3) Validate end date
 * 4) Check survey contain at least 1 question
 * 5) Check selective question contain at least 1 option
 *
 * @param {SurveyCreateRequest} surveyData Survey data
 * @returns {InputCheckResult} Validate result message and error question index(-1 means SurveyDataForm)
 */
export const validateSurveyData = (surveyData: SurveyCreateRequest): InputCheckResult => {
  const errorIndex = -1;
  const currentDate = new Date();
  const startedDate = surveyData.startedDate !== '' ? new Date(surveyData.startedDate) : null;
  const endedDate = surveyData.endedDate !== '' ? new Date(surveyData.endedDate) : null;

  // Check survey title and description is not empty
  if (isEmptyString(surveyData.title) || isEmptyString(surveyData.description)) {
    return {
      message: ValidationErrorMessage.EMPTY_INPUT,
      index: errorIndex,
    };
  }

  // Check survey date is not empty and valid
  if (startedDate !== null && endedDate !== null) {
    if (!validateStartDate(startedDate, currentDate)) {
      return {
        message: ValidationErrorMessage.EARLY_START,
        index: errorIndex,
      };
    }
    if (!validateEndDate(startedDate, endedDate, 1)) {
      return {
        message: ValidationErrorMessage.EARLY_END,
        index: errorIndex,
      };
    }
  } else {
    return {
      message: ValidationErrorMessage.EMPTY_INPUT,
      index: errorIndex,
    };
  }

  const { questions } = surveyData;

  // Check survey has least 1 question
  if (isEmptyArray(questions)) {
    return {
      message: ValidationErrorMessage.NO_QUESTION,
      index: errorIndex,
    };
  }

  // Check each questions
  for (let i = 0; i < surveyData.questions.length; i += 1) {
    // Check question title and description is not empty
    if (isEmptyString(questions[i].title) || isEmptyString(questions[i].description)) {
      return {
        message: ValidationErrorMessage.EMPTY_INPUT,
        index: i,
      };
    }

    if (
      questions[i].questionType === QuestionType.SINGLE_CHOICE ||
      questions[i].questionType === QuestionType.MULTIPLE_CHOICES
    ) {
      const options = questions[i].questionOptions;

      // Check selective question has least 1 option
      if (typeof options === 'undefined' || isEmptyArray(options)) {
        return {
          message: ValidationErrorMessage.NO_OPTION,
          index: i,
        };
      }

      // Check selective question option is not empty
      for (let j = 0; j < options.length; j += 1) {
        if (isEmptyString(options[j].option)) {
          return {
            message: ValidationErrorMessage.EMPTY_INPUT,
            index: i,
          };
        }
      }
    }
  }

  return {
    message: ValidationErrorMessage.OK,
    index: errorIndex,
  };
};

/** 장문 답변의 최소 글자 수. 앞뒤 공백은 세지 않는다. */
export const LONG_ANSWER_MIN_LENGTH = 10;

const REQUIRED_CHOICE = '필수 질문이에요. 선택지를 골라주세요.';
const REQUIRED_TEXT = '필수 질문이에요. 답변을 입력해주세요.';

/**
 * 한개의 질문에 대한 답변을 검증
 * 1) 필수 응답 질문의 답변이 비어있으면 제출할 수 없음
 * 2) 'LONG_ANSWER'는 필수가 아니어도 답변을 썼다면 최소 글자 수를 채워야 함
 *
 * @param {AnsweredQuestion | undefined} answer 아직 답변하지 않았으면 'undefined'
 * @param {QuestionBankResponse} question
 * @returns {string} 제출할 수 없는 이유. 문제가 없으면 빈 문자열
 */
export const getSurveyAnswerError = (answer: AnsweredQuestion | undefined, question: QuestionBankResponse): string => {
  const { isRequired } = question;
  // 서버는 질문 유형을 이름으로 보낸다.
  const questionType =
    typeof question.questionType === 'string' ? QuestionType[question.questionType] : question.questionType;

  switch (questionType) {
    case QuestionType.MULTIPLE_CHOICES:
      return isRequired && !answer?.multipleChoices?.length ? REQUIRED_CHOICE : '';
    case QuestionType.SINGLE_CHOICE:
      return isRequired && answer?.singleChoice === undefined ? REQUIRED_CHOICE : '';
    case QuestionType.SHORT_ANSWER:
      return isRequired && !answer?.shortAnswer?.trim() ? REQUIRED_TEXT : '';
    case QuestionType.LONG_ANSWER: {
      const { length } = answer?.longAnswer?.trim() ?? '';
      if (length === 0) {
        return isRequired ? REQUIRED_TEXT : '';
      }
      return length < LONG_ANSWER_MIN_LENGTH
        ? `답변이 너무 짧아요. ${LONG_ANSWER_MIN_LENGTH}자 이상 입력해주세요.`
        : '';
    }
    default:
      return '';
  }
};
