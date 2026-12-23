import axios, { AxiosError, AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from 'axios';

import { requests } from './request';

const instance: AxiosInstance = axios.create({
  // 배포할 때는 빌드 시점에 REACT_APP_API_BASE_URL을 지정합니다. (sample.env 참고)
  baseURL: process.env.REACT_APP_API_BASE_URL || 'http://localhost:8080/v1',
  withCredentials: true,
});

/** `CERTIFICATION_NOT_COMPLETED` of the API server, which is sent with status 401. */
const CERTIFICATION_REQUIRED = '설문조사에 필요한 인증을 하지 않았습니다.';

let handleSessionExpired = () => {};

/**
 * Set what to do when the server answers that the session has ended.
 *
 * @param {() => void} handler Called before the failed request is rejected
 */
export const setSessionExpiredHandler = (handler: () => void) => {
  handleSessionExpired = handler;
};

/**
 * The server also answers 401 to a wrong password and to a survey that needs a certification.
 * The user is still signed in (or was never) in those cases.
 */
const isSessionExpired = ({ response, config }: AxiosError): boolean =>
  response?.status === 401 && config?.url !== requests.login && response.data !== CERTIFICATION_REQUIRED;

// 요청 인터셉터 추가하기
instance.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // 요청이 전달되기 전에 작업 수행
    // TODO: Validate request interface
    return config;
  },
  (error: AxiosError) => {
    // 요청 오류가 있는 작업 수행
    return Promise.reject(error);
  }
);

// 응답 인터셉터 추가하기
instance.interceptors.response.use(
  (response: AxiosResponse) => {
    // 2xx 범위에 있는 상태 코드는 이 함수를 트리거 합니다.
    // 응답 데이터가 있는 작업 수행
    return response;
  },
  (error: AxiosError) => {
    // 2xx 외의 범위에 있는 상태 코드는 이 함수를 트리거 합니다.
    // 응답 오류가 있는 작업 수행
    if (isSessionExpired(error)) {
      handleSessionExpired();
    }
    return Promise.reject(error);
  }
);
export default instance;
