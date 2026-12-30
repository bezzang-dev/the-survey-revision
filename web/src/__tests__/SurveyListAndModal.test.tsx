import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AxiosResponse } from 'axios';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';

import axios from '../api/axios';
import SurveyListTable from '../components/SurveyListTable';
import { store } from '../reducers/store';
import SurveyListPage from '../routes/SurveyPages/SurveyListPage';
import { lightTheme } from '../themes/lightTheme';
import { CertificationType } from '../types/request';
import { SurveyAbstractResponse } from '../types/response/Survey';
import { formatDDay } from '../utils/dateFormat';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** The server sends Korean time without an offset. */
const kstString = (time: number) => new Date(time + 9 * HOUR).toISOString().substring(0, 19);

const survey = (overrides: Partial<SurveyAbstractResponse>): SurveyAbstractResponse =>
  ({
    surveyId: '1',
    authorId: 1,
    title: '설문',
    description: '설명',
    startedDate: kstString(Date.now() - DAY),
    endedDate: kstString(Date.now() + 3 * DAY + 2 * HOUR),
    certificationTypes: [],
    ...overrides,
  } as SurveyAbstractResponse);

const SURVEYS = [
  survey({ surveyId: '1', title: '세 날 남은 설문', certificationTypes: [CertificationType.KAKAO] }),
  survey({ surveyId: '2', title: '오늘 끝나는 설문', endedDate: kstString(Date.now() + 2 * HOUR) }),
  survey({ surveyId: '3', title: '끝난 설문', endedDate: kstString(Date.now() - 2 * HOUR) }),
];

const renderListPage = () => {
  jest.spyOn(axios, 'get').mockResolvedValue({
    data: { surveys: SURVEYS, page: 1, totalSurveys: SURVEYS.length, totalPages: 1 },
  } as AxiosResponse);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/survey']}>
          <SurveyListPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
};

const rowOf = async (title: string) => {
  const titleButton = await screen.findByRole('button', { name: title });
  return titleButton.closest('tr') as HTMLTableRowElement;
};

afterEach(() => jest.restoreAllMocks());

describe('[Survey list]', () => {
  it('says that a survey needs no certification instead of showing an icon', async () => {
    renderListPage();

    expect(within(await rowOf('오늘 끝나는 설문')).getByText('제한 없음')).toBeInTheDocument();
    expect(within(await rowOf('세 날 남은 설문')).queryByText('제한 없음')).not.toBeInTheDocument();
  });

  it('shows how many days are left under the end date', async () => {
    renderListPage();

    expect(within(await rowOf('세 날 남은 설문')).getByText('D-3')).toBeInTheDocument();
    expect(within(await rowOf('오늘 끝나는 설문')).getByText('오늘 마감')).toBeInTheDocument();
    expect(within(await rowOf('끝난 설문')).getByText('마감됨')).toBeInTheDocument();
  });

  it('opens the preview from the title button', async () => {
    renderListPage();

    fireEvent.click(await screen.findByRole('button', { name: '오늘 끝나는 설문' }));

    expect(screen.getByRole('dialog', { name: '오늘 끝나는 설문' })).toBeInTheDocument();
  });

  it('opens the preview from anywhere on the row', async () => {
    renderListPage();

    fireEvent.click(within(await rowOf('끝난 설문')).getByText('제한 없음'));

    expect(screen.getByRole('dialog', { name: '끝난 설문' })).toBeInTheDocument();
  });

  it('opens the preview once when the title button is clicked inside the row', () => {
    const setSelectedSurveyIndex = jest.fn();
    const setPreviewModalOpen = jest.fn();
    render(
      <SurveyListTable
        surveys={SURVEYS}
        setSelectedSurveyIndex={setSelectedSurveyIndex}
        setPreviewModalOpen={setPreviewModalOpen}
        theme={lightTheme}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '끝난 설문' }));

    expect(setSelectedSurveyIndex).toHaveBeenCalledTimes(1);
    expect(setSelectedSurveyIndex).toHaveBeenCalledWith(2);
    expect(setPreviewModalOpen).toHaveBeenCalledTimes(1);
    expect(setPreviewModalOpen).toHaveBeenCalledWith(true);
  });
});

describe('[Survey preview dialog]', () => {
  /** A browser focuses a button when it is clicked. fireEvent does not, so do it here. */
  const clickTitle = async (title: string) => {
    const titleButton = await screen.findByRole('button', { name: title });
    titleButton.focus();
    fireEvent.click(titleButton);
    return screen.getByRole('dialog', { name: title });
  };

  const openPreview = async (title: string) => {
    renderListPage();
    return clickTitle(title);
  };

  it('closes with the close button', async () => {
    await openPreview('세 날 남은 설문');

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the test id of the close button', async () => {
    await openPreview('세 날 남은 설문');

    fireEvent.click(screen.getByTestId('closeModal'));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes with Escape and gives the focus back to the title button', async () => {
    await openPreview('세 날 남은 설문');
    expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '세 날 남은 설문' })).toHaveFocus();
  });

  it('shows the required certifications by name, or that there is none', async () => {
    const dialog = await openPreview('세 날 남은 설문');
    expect(within(dialog).getByText('카카오계정')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    const noneDialog = await clickTitle('오늘 끝나는 설문');
    expect(within(noneDialog).getByText('제한 없음')).toBeInTheDocument();
  });

  it.each([
    ['세 날 남은 설문', 'D-3'],
    ['오늘 끝나는 설문', '오늘 마감'],
    ['끝난 설문', '마감됨'],
  ])('shows how many days are left for %s', async (title, label) => {
    const dialog = await openPreview(title);

    expect(within(dialog).getByText(label)).toBeInTheDocument();
  });
});

describe('formatDDay', () => {
  it.each([
    [-1, '마감됨'],
    [-30, '마감됨'],
    [0, '오늘 마감'],
    [1, 'D-1'],
    [12, 'D-12'],
  ])('describes %i days as %s', (remainDate, label) => {
    expect(formatDDay(remainDate)).toBe(label);
  });
});
