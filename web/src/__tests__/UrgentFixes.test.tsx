import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { AnyAction } from 'redux';

import axios from '../api/axios';
import App from '../App';
import SurveyPreviewModal from '../components/Modal/SurveyPreviewModal';
import { store } from '../reducers/store';
import { lightTheme } from '../themes/lightTheme';
import { setLoggedIn, setSubPageOpen } from '../types/header';
import { SurveyAbstractResponse } from '../types/response/Survey';
import { setPhoneNumber, setUserAddress, setUserId } from '../types/user';
import { getDDay, parseKstDate } from '../utils/dateFormat';
import { clearUserInformation } from '../utils/UserUtils';

type Reply = { status: number; data?: unknown } | 'offline';

const SESSION_EXPIRED: Reply = { status: 401, data: '권한이 없습니다.' };
const PROFILE = {
  userId: 1,
  email: 'user@test.com',
  name: 'user',
  phoneNumber: '01012345678',
  address: null,
  profileImage: null,
  point: 50,
};

/** Replies by `method url`. The adapter is replaced so that the real interceptors run. */
let replies: Record<string, Reply>;
let sent: Array<{ key: string; body: unknown }>;
const originalAdapter = axios.defaults.adapter;

const fakeAdapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
  const key = `${config.method} ${config.url}`;
  sent.push({ key, body: config.data ? JSON.parse(config.data) : undefined });

  const reply = replies[key] ?? { status: 404, data: `no reply for ${key}` };
  if (reply === 'offline') {
    throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  }
  const response = { ...reply, data: reply.data, statusText: '', headers: {}, config } as AxiosResponse;
  if (reply.status >= 400) {
    throw new AxiosError(`status ${reply.status}`, 'ERR', config, undefined, response);
  }
  return response;
};

const bodyOf = (key: string) => sent.filter((request) => request.key === key).map((request) => request.body);

const dispatch = (action: AnyAction) => act(() => (store.dispatch as (value: AnyAction) => void)(action));

const createQueryClient = () => new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });

const renderApp = (path: string, queryClient = createQueryClient()) =>
  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

const input = (container: HTMLElement, name: string) =>
  container.querySelector(`input[name="${name}"]`) as HTMLInputElement;

const type = (element: Element, value: string) => fireEvent.change(element, { target: { value } });

/** jsdom does not submit on Enter. Browsers click the first submit button of the form, so do the same here. */
const pressEnter = (element: HTMLInputElement) => {
  const form = element.form as HTMLFormElement;
  const defaultButton = Array.from(form.elements).find((item) => (item as HTMLButtonElement).type === 'submit');
  if (defaultButton) {
    fireEvent.click(defaultButton);
  } else {
    fireEvent.submit(form);
  }
};

const save = () => fireEvent.click(screen.getByRole('button', { name: '개인정보 저장하기' }));

const isLoggedIn = () => store.getState().header.isLoggedIn;

beforeEach(() => {
  replies = {};
  sent = [];
  axios.defaults.adapter = fakeAdapter;
  Element.prototype.scrollIntoView = jest.fn();
});

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  act(() => clearUserInformation(store.dispatch));
  dispatch(setLoggedIn(false));
  dispatch(setSubPageOpen(false));
});

describe('[Profile]', () => {
  /** The password is never persisted, so this is the state right after a page reload. */
  const openProfileAfterReload = () => {
    dispatch(setLoggedIn(true));
    dispatch(setPhoneNumber('01012345678'));
    dispatch(setUserAddress('서울'));
    return renderApp('/mypage');
  };

  it('sends only the changed field after a reload and confirms the save', async () => {
    replies['patch /users/profile'] = { status: 200, data: { ...PROFILE, address: '부산' } };
    const { container } = openProfileAfterReload();

    type(input(container, 'address'), '부산');
    save();

    expect(await screen.findByText('개인정보를 저장했어요.')).toBeInTheDocument();
    expect(bodyOf('patch /users/profile')).toEqual([{ address: '부산' }]);
    expect(store.getState().userInformation.address).toBe('부산');
    expect(isLoggedIn()).toBe(true);
  });

  it('sends the password only when a new one is typed, and empties the field afterwards', async () => {
    replies['patch /users/profile'] = { status: 200, data: { ...PROFILE, address: '서울' } };
    const { container } = openProfileAfterReload();

    type(input(container, 'password'), 'Password41@');
    save();

    expect(await screen.findByText('개인정보를 저장했어요.')).toBeInTheDocument();
    expect(bodyOf('patch /users/profile')).toEqual([{ password: 'Password41@' }]);
    expect(input(container, 'password').value).toBe('');
  });

  it.each<[string, Reply, string]>([
    ['400', { status: 400, data: '유효하지 않은 요청입니다' }, '입력한 내용을 다시 확인해주세요.'],
    ['500', { status: 500 }, '저장하지 못했어요. 잠시 후 다시 시도해주세요.'],
    ['offline', 'offline', '저장하지 못했어요. 잠시 후 다시 시도해주세요.'],
  ])('keeps the user signed in and the input when saving fails: %s', async (_name, reply, message) => {
    replies['patch /users/profile'] = reply;
    const { container } = openProfileAfterReload();

    type(input(container, 'address'), '부산');
    save();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(isLoggedIn()).toBe(true);
    expect(input(container, 'address').value).toBe('부산');
  });

  it.each([
    ['password', 'short', /비밀번호는/],
    ['phoneNumber', '123', '전화번호를 다시 확인해주세요.'],
    ['address', '  ', '주소는 비워 둘 수 없어요.'],
  ])('does not send an invalid %s', async (name, value, message) => {
    const { container } = openProfileAfterReload();

    type(input(container, name), value);
    save();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('asks to sign in again when the session has ended', async () => {
    replies['patch /users/profile'] = SESSION_EXPIRED;
    const { container } = openProfileAfterReload();

    type(input(container, 'address'), '부산');
    save();

    expect(await screen.findByText('로그인이 만료됐어요. 다시 로그인해주세요.')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('이메일을 입력하세요.')).toBeInTheDocument();
  });

  it('does not turn missing values into real ones right after login', async () => {
    replies['post /auth/login'] = { status: 200, data: PROFILE };
    replies['get /users/profile'] = { status: 200, data: PROFILE };
    replies['patch /users/profile'] = { status: 200, data: { ...PROFILE, phoneNumber: '01099998888' } };
    const { container } = renderApp('/login');

    type(input(container, 'email'), 'user@test.com');
    type(input(container, 'password'), 'Password40@');
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    fireEvent.click(await screen.findByRole('button', { name: '사용자 메뉴 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '마이페이지' }));

    await screen.findByRole('button', { name: '개인정보 저장하기' });
    expect(input(container, 'address').value).toBe('');
    expect(input(container, 'address').placeholder).toBe('주소를 입력해주세요');

    type(input(container, 'phoneNumber'), '01099998888');
    save();

    expect(await screen.findByText('개인정보를 저장했어요.')).toBeInTheDocument();
    expect(bodyOf('patch /users/profile')).toEqual([{ phoneNumber: '01099998888' }]);
  });

  it('does not open the gifticon modal when Enter is pressed in a field', () => {
    const { container } = openProfileAfterReload();

    fireEvent.click(screen.getAllByTitle('수정하기')[2]);
    expect(input(container, 'address')).toBeEnabled();
    type(input(container, 'address'), '부산');
    pressEnter(input(container, 'address'));

    expect(screen.queryByText('보유 포인트')).not.toBeInTheDocument();
    expect(input(container, 'address')).toBeEnabled();
    expect(input(container, 'address').value).toBe('부산');

    fireEvent.click(screen.getByRole('button', { name: '기프티콘 구매' }));
    expect(screen.getByText('보유 포인트')).toBeInTheDocument();
  });

  it('stores the user id sent by the server after login and after loading the profile', async () => {
    replies['post /auth/login'] = { status: 200, data: PROFILE };
    replies['get /users/profile'] = { status: 200, data: PROFILE };
    const { container } = renderApp('/login');

    type(input(container, 'email'), 'user@test.com');
    type(input(container, 'password'), 'Password40@');
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    fireEvent.click(await screen.findByRole('button', { name: '사용자 메뉴 열기' }));
    expect(store.getState().userInformation.authorId).toBe(1);

    dispatch(setUserId(0));
    fireEvent.click(screen.getByRole('button', { name: '마이페이지' }));
    await waitFor(() => expect(store.getState().userInformation.authorId).toBe(1));
  });
});

describe('[Session]', () => {
  it('moves to the login page when the session has ended', async () => {
    replies['get /users/profile'] = SESSION_EXPIRED;
    dispatch(setLoggedIn(true));
    dispatch(setUserAddress('서울'));
    renderApp('/');

    fireEvent.click(screen.getByRole('button', { name: '사용자 메뉴 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '마이페이지' }));

    expect(await screen.findByText('로그인이 만료됐어요. 다시 로그인해주세요.')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('이메일을 입력하세요.')).toBeInTheDocument();
    expect(isLoggedIn()).toBe(false);
    expect(store.getState().userInformation.address).toBe('');
  });

  it('still opens the profile page when the server is unreachable', async () => {
    replies['get /users/profile'] = 'offline';
    dispatch(setLoggedIn(true));
    renderApp('/');

    fireEvent.click(screen.getByRole('button', { name: '사용자 메뉴 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '마이페이지' }));

    expect(await screen.findByText(/최신 정보를 불러오지 못했어요/)).toBeInTheDocument();
    expect(isLoggedIn()).toBe(true);
  });

  it('does not treat a wrong password as an ended session', async () => {
    replies['post /auth/login'] = { status: 401, data: '이메일 혹은 비밀번호가 정확하지 않습니다.' };
    const { container } = renderApp('/login');

    type(input(container, 'email'), 'user@test.com');
    type(input(container, 'password'), 'Password40@');
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);

    expect(await screen.findByText('아이디 또는 비밀번호를 확인해주세요.')).toBeInTheDocument();
    expect(screen.queryByText(/로그인이 만료/)).not.toBeInTheDocument();
  });
});

describe('[Survey result]', () => {
  const LIST = { status: 200, data: [{ surveyId: 7, title: '점심 설문' }] };
  const EMPTY_TEXT = /아직 설문을 만들지 않았어요/;

  beforeEach(() => dispatch(setLoggedIn(true)));

  it.each<[string, Reply]>([
    ['500', { status: 500 }],
    ['offline', 'offline'],
  ])('does not call a failed request an empty list, and can retry: %s', async (_name, reply) => {
    replies['get /users/surveys'] = reply;
    renderApp('/mypage/survey-result');

    expect(await screen.findByText(/설문 결과 목록을 불러오지 못했어요/)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TEXT)).not.toBeInTheDocument();

    replies['get /users/surveys'] = LIST;
    fireEvent.click(screen.getByRole('button', { name: '다시 시도하기' }));
    expect(await screen.findByText('점심 설문')).toBeInTheDocument();
  });

  it.each<[string, Reply]>([
    ['500', { status: 500 }],
    ['offline', 'offline'],
  ])('shows the error when a refetch fails after the list was loaded, and can retry: %s', async (_name, reply) => {
    const queryClient = createQueryClient();
    replies['get /users/surveys'] = LIST;
    renderApp('/mypage/survey-result', queryClient);
    expect(await screen.findByText('점심 설문')).toBeInTheDocument();

    replies['get /users/surveys'] = reply;
    await act(() => queryClient.refetchQueries(['SurveyResultList']));
    expect(await screen.findByText(/설문 결과 목록을 불러오지 못했어요/)).toBeInTheDocument();
    expect(screen.queryByText('점심 설문')).not.toBeInTheDocument();

    replies['get /users/surveys'] = LIST;
    fireEvent.click(screen.getByRole('button', { name: '다시 시도하기' }));
    expect(await screen.findByText('점심 설문')).toBeInTheDocument();
  });

  it('tells that there is no survey yet when the list is empty', async () => {
    replies['get /users/surveys'] = { status: 200, data: [] };
    renderApp('/mypage/survey-result');

    expect(await screen.findByText(EMPTY_TEXT)).toBeInTheDocument();
  });

  it('shows the count and ratio of each option and the written answers', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const question = { questionDescription: '', textAnswers: [], optionAnswers: [] };
    replies['get /users/surveys'] = LIST;
    replies['get /users/surveys/7'] = {
      status: 200,
      data: {
        surveyId: 7,
        surveyTitle: '점심 설문',
        results: [
          {
            ...question,
            questionBankId: 11,
            questionTitle: '메뉴',
            questionType: 'SINGLE_CHOICE',
            questionNo: 1,
            optionAnswers: [
              { questionOptionId: 1, option: '김밥', totalResponseCount: 3 },
              { questionOptionId: 2, option: '라면', totalResponseCount: 1 },
            ],
          },
          {
            ...question,
            questionBankId: 12,
            questionTitle: '이유',
            questionType: 'LONG_ANSWER',
            questionNo: 2,
            textAnswers: ['맛있어서 자주 먹어요', '가까워서 자주 가요'],
          },
          { ...question, questionBankId: 13, questionTitle: '음료', questionType: 'MULTIPLE_CHOICES', questionNo: 3 },
        ],
      },
    };
    renderApp('/mypage/survey-result');
    fireEvent.click(await screen.findByRole('button', { name: /점심 설문/ }));

    const item = async (title: RegExp) => (await screen.findByText(title)).closest('li') as HTMLElement;
    const menu = await item(/메뉴/);
    expect(within(menu).getByText('김밥').closest('li')).toHaveTextContent('3건 (75%)');
    expect(within(menu).getByText('라면').closest('li')).toHaveTextContent('1건 (25%)');
    expect(within(menu).getByText(/응답이 없는 선택지는 표시되지 않아요/)).toBeInTheDocument();

    const reason = await item(/이유/);
    expect(within(reason).getByText('맛있어서 자주 먹어요')).toBeInTheDocument();
    expect(within(reason).getByText('가까워서 자주 가요')).toBeInTheDocument();

    expect(await item(/음료/)).toHaveTextContent('아직 응답이 없어요');

    const keyWarnings = consoleError.mock.calls.filter(([message]) => `${message}`.includes('unique "key"'));
    consoleError.mockRestore();
    expect(keyWarnings).toEqual([]);
  });
});

describe('[Survey participation]', () => {
  const survey = (question: object) => ({
    status: 200,
    data: {
      surveyId: 7,
      title: '점심 설문',
      description: '설명',
      startedDate: '2020-01-01T00:00:00',
      endedDate: '2099-01-01T00:00:00',
      certificationTypes: ['NONE'],
      questions: [{ questionBankId: 11, title: '이유', description: '설명', questionOptions: null, ...question }],
    },
  });
  const submit = () => fireEvent.click(screen.getByRole('button', { name: '제출하기' }));

  beforeEach(() => dispatch(setLoggedIn(true)));

  it.each([true, false])('explains the minimum length of a long answer (required: %s)', async (isRequired) => {
    replies['get /surveys/7'] = survey({ questionType: 'LONG_ANSWER', isRequired });
    renderApp('/survey/7');

    const answer = await screen.findByPlaceholderText('답변을 입력해주세요');
    expect(screen.getByText(/10자 이상 입력해주세요/)).toHaveTextContent('현재 0자');

    type(answer, ' 짧은 답변 ');
    expect(screen.getByText(/10자 이상 입력해주세요/)).toHaveTextContent('현재 5자');
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent('답변이 너무 짧아요. 10자 이상 입력해주세요.');
    expect(screen.queryByText('제출하시겠습니까?')).not.toBeInTheDocument();

    type(answer, '열 글자가 넘는 충분한 답변');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    submit();
    expect(screen.getByText('제출하시겠습니까?')).toBeInTheDocument();
  });

  it('explains that a required question is not answered', async () => {
    replies['get /surveys/7'] = survey({ questionType: 'SHORT_ANSWER', isRequired: true });
    renderApp('/survey/7');

    await screen.findByPlaceholderText('답변을 입력해주세요');
    submit();

    expect(screen.getByRole('alert')).toHaveTextContent('필수 질문이에요. 답변을 입력해주세요.');
  });

  it('keeps the user signed in when the survey needs a certification', async () => {
    replies['get /surveys/7'] = survey({ questionType: 'SHORT_ANSWER', isRequired: true });
    replies['post /surveys/submit'] = { status: 401, data: '설문조사에 필요한 인증을 하지 않았습니다.' };
    renderApp('/survey/7');

    type(await screen.findByPlaceholderText('답변을 입력해주세요'), '답변');
    submit();
    fireEvent.click(screen.getByRole('button', { name: '확인' }));

    expect(await screen.findByText('경고')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '제출하기' })).toBeInTheDocument();
    expect(screen.queryByText(/로그인이 만료/)).not.toBeInTheDocument();
    expect(isLoggedIn()).toBe(true);
  });
});

// 한국 시간대에서는 고치기 전에도 통과한다. 버그를 재현하려면 TZ=UTC로 실행한다.
describe('[Server date]', () => {
  afterEach(() => jest.useRealTimers());

  it.each<[string, string | Date, string]>([
    ['no offset', '2030-01-01T09:00:00', '2030-01-01T00:00:00.000Z'],
    ['Z', '2030-01-01T09:00:00Z', '2030-01-01T09:00:00.000Z'],
    ['+09:00', '2030-01-01T09:00:00+09:00', '2030-01-01T00:00:00.000Z'],
    ['-05:00', '2030-01-01T09:00:00-05:00', '2030-01-01T14:00:00.000Z'],
    ['Date', new Date('2030-01-01T09:00:00Z'), '2030-01-01T09:00:00.000Z'],
  ])('reads a date as Korean time only when it has no offset: %s', (_name, date, expected) => {
    expect(parseKstDate(date).toISOString()).toBe(expected);
  });

  it('counts the days left in Korean time', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2030-01-01T00:00:00Z'));

    expect(getDDay('2030-01-03T09:00:00')).toBe(2);
    expect(getDDay('2030-01-03T08:59:59')).toBe(1);
  });
});

describe('[Survey preview]', () => {
  /** 2030-01-01T09:00:00 in Korean time. */
  const START = new Date('2030-01-01T00:00:00Z');

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const openPreview = (now: number) => {
    jest.setSystemTime(now);
    const surveyItem = {
      surveyId: '7',
      title: '점심 설문',
      description: '설명',
      startedDate: '2030-01-01T09:00:00',
      endedDate: '2030-01-03T09:00:00',
      certificationTypes: [],
    } as unknown as SurveyAbstractResponse;
    render(
      <MemoryRouter>
        <SurveyPreviewModal surveyItem={surveyItem} setPreviewModalOpen={jest.fn()} theme={lightTheme} />
      </MemoryRouter>
    );
  };
  const button = () => screen.getByRole('button', { name: /참여/ });

  it('opens even if the timer skipped the exact start time, as in a background tab', () => {
    openPreview(START.getTime() - 10_000);
    expect(button()).toBeDisabled();
    expect(button()).toHaveTextContent(/^10초 이후 참여가능$/);

    act(() => {
      jest.setSystemTime(START.getTime() + 30_000);
      jest.advanceTimersByTime(1000);
    });

    expect(button()).toBeEnabled();
    expect(button()).toHaveTextContent('설문 조사 참여하기');
  });

  it('does not open before the start time', () => {
    openPreview(START.getTime() - 500);

    expect(button()).toBeDisabled();
    expect(button()).toHaveTextContent(/^1초 이후 참여가능$/);
  });
});
