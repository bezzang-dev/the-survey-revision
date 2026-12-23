import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError } from 'axios';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { AnyAction } from 'redux';

import App from '../App';
import axios from '../api/axios';
import { requests } from '../api/request';
import { store } from '../reducers/store';
import { setLoggedIn, setSubPageOpen } from '../types/header';
import { responseErrorHandle } from '../utils/responseErrorHandle';
import { validatePassword } from '../utils/validate';

const dispatch = (action: AnyAction) => act(() => (store.dispatch as (value: AnyAction) => void)(action));

const renderApp = (path: string, queryClient = new QueryClient()) =>
  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

const type = (container: HTMLElement, name: string, value: string) =>
  fireEvent.change(container.querySelector(`input[name="${name}"]`) as HTMLInputElement, { target: { value } });

const httpError = (status: number, data: string) =>
  Object.assign(new Error(), { isAxiosError: true, response: { status, data } });

describe('[Core Flow Test]', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    dispatch(setLoggedIn(false));
    dispatch(setSubPageOpen(false));
  });

  it.each([
    ['wrong password', httpError(401, '이메일 혹은 비밀번호가 정확하지 않습니다.'), '아이디 또는 비밀번호를 확인해주세요.'],
    ['unreachable server', new Error('Network Error'), '서버에 연결할 수 없어요. 잠시 후 다시 시도해주세요.'],
  ])('tells the user why login failed: %s', async (_name, error, message) => {
    jest.spyOn(axios, 'post').mockRejectedValue(error);
    const { container } = renderApp('/login');

    type(container, 'email', 'user@test.com');
    type(container, 'password', 'Password40@');
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(store.getState().header.isLoggedIn).toBe(false);
  });

  it('ends the server session and drops cached data on logout', async () => {
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ status: 200 });
    const queryClient = new QueryClient();
    queryClient.setQueryData(['private'], 'previous user');
    dispatch(setLoggedIn(true));
    dispatch(setSubPageOpen(true));
    renderApp('/', queryClient);

    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));

    await waitFor(() => expect(store.getState().header.isLoggedIn).toBe(false));
    expect(get).toHaveBeenCalledWith(requests.logout);
    expect(queryClient.getQueryData(['private'])).toBeUndefined();
  });

  it('shows which field is already taken on register', async () => {
    jest.spyOn(axios, 'post').mockRejectedValue(httpError(409, '이미 사용 중인 이메일입니다.'));
    const { container } = renderApp('/register');

    type(container, 'email', 'user@test.com');
    fireEvent.click(screen.getAllByRole('button', { name: '인증요청' })[0]);
    type(container, 'password', 'Password40@');
    type(container, 'confirmPassword', 'Password40@');
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 확인' }));
    type(container, 'name', 'user');
    type(container, 'phoneNumber', '01012345678');
    fireEvent.click(container.querySelector('input[name="agreeService"]') as HTMLInputElement);
    fireEvent.click(container.querySelector('input[name="agreeInformation"]') as HTMLInputElement);
    fireEvent.click(screen.getByRole('button', { name: '회원가입 완료하기' }));

    expect(await screen.findByText('이미 사용 중인 이메일입니다.')).toBeInTheDocument();
  });

  it('does not offer certifications the server cannot verify', () => {
    dispatch(setLoggedIn(true));
    renderApp('/mypage/auth-list');

    const certifications = screen.getAllByRole('button', { name: /본인인증/ });
    expect(certifications).toHaveLength(6);
    certifications.forEach((button) => {
      expect(button).toHaveTextContent('본인인증 준비 중');
      expect(button).toBeDisabled();
    });
  });

  it('does not let a new survey require a certification nobody can get', () => {
    dispatch(setLoggedIn(true));
    const { container } = renderApp('/survey/form');

    expect(screen.getByText('필수 인증 (준비 중) :')).toBeInTheDocument();
    expect(container.querySelector('input[id^="certification"]')).toBeNull();
  });

  it('explains that a survey needs a certification that is not available yet', () => {
    const error = httpError(401, '설문조사에 필요한 인증을 하지 않았습니다.') as unknown as AxiosError;

    expect(responseErrorHandle(error)).toEqual([
      '본인인증이 필요한 설문이에요. 본인인증은 아직 준비 중이에요.',
      '설문 리스트로 돌아가기',
      '/survey',
    ]);
  });

  /** Same cases as the rule in `UserRegisterRequestDto` of the API server. */
  it.each([
    ['Password40@', true],
    ['Abcdef1&', true],
    ['abcd123!', false],
    ['ABCD123!', false],
    ['Abcd123-', false],
    ['Abcd 123!', false],
    ['Abc123!', false],
  ])('applies the password rule of the server: %s', (password, expected) => {
    expect(validatePassword(password)).toBe(expected);
  });
});
