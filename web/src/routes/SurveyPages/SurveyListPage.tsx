import React, { useEffect, useState } from 'react';

import { useQuery } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import styled from 'styled-components';

import { fetchSurveyList } from '../../api/fetchFunctions';
import { CertificationTooltips } from '../../components/CertificationIconList';
import ErrorPage from '../../components/ErrorPage';
import Header from '../../components/Header';
import { SurveyPreviewModal } from '../../components/Modal';
import Pagination from '../../components/Pagination';
import SurveyListSkeleton from '../../components/Skeleton/SurveyListSkeleton';
import { ListLayout } from '../../components/SurveyList/layout';
import SurveyListTable from '../../components/SurveyListTable';
import { useTheme } from '../../hooks/useTheme';
import { SurveyPageResponse } from '../../types/response/Survey';
import { responseErrorHandle } from '../../utils/responseErrorHandle';

const Container = styled.div`
  width: 100%;
  min-height: 100dvh;
  background-color: ${(props) => props.theme.colors.container};
`;

const PaginationWrapper = styled.div`
  margin-top: 8px;
`;

export default function SurveyListPage() {
  const [theme, toggleTheme] = useTheme();
  const [page, setPage] = useState<number>(1);
  const [previewModalOpen, setPreviewModalOpen] = useState<boolean>(false);
  const [selectedSurveyIndex, setSelectedSurveyIndex] = useState<number>(0);
  const [errorLabel, setErrorLabel] = useState<string>('');
  const [errorButtonText, setErrorButtonText] = useState<string>('');
  const [errorNavigate, setErrorNavigate] = useState<string>('');

  const { data, isLoading, isError, error } = useQuery<SurveyPageResponse>(['surveyPage', page], fetchSurveyList, {
    cacheTime: 5 * 60 * 1000, // 5 minutes
    staleTime: 20 * 1000, // 20 seconds
    retry: 1,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (isError) {
      const errorMessages: string[] = responseErrorHandle(error as AxiosError);

      setErrorLabel(`${errorMessages[0]}`);
      setErrorButtonText(errorMessages[1]);
      setErrorNavigate(errorMessages[2]);
    }
  }, [isError]);

  if (isError) {
    return (
      <ErrorPage
        labelText={errorLabel}
        buttonText={errorButtonText}
        navigateRoute={errorNavigate}
        theme={theme}
        toggleTheme={toggleTheme}
      />
    );
  }

  if (isLoading) {
    return (
      <Container theme={theme}>
        <Header theme={theme} toggleTheme={toggleTheme} />
        <ListLayout>
          <SurveyListSkeleton numOfSurveyRow={8} theme={theme} />
        </ListLayout>
      </Container>
    );
  }

  if (data.surveys.length === 0) {
    return (
      <ErrorPage
        labelText="앗! 아직 참여 가능한 설문이 없어요."
        buttonText="설문 만들러 가기"
        navigateRoute="/survey/form"
        theme={theme}
        toggleTheme={toggleTheme}
      />
    );
  }

  return (
    <Container theme={theme}>
      <Header theme={theme} toggleTheme={toggleTheme} />
      <ListLayout>
        <SurveyListTable
          theme={theme}
          surveys={data.surveys}
          setSelectedSurveyIndex={setSelectedSurveyIndex}
          setPreviewModalOpen={setPreviewModalOpen}
        />
        <PaginationWrapper>
          <Pagination
            currentPage={page}
            numOfTotalPage={data.totalPages}
            numOfPageToShow={5}
            setPage={setPage}
            theme={theme}
          />
        </PaginationWrapper>
      </ListLayout>
      {previewModalOpen && (
        <SurveyPreviewModal
          surveyItem={data.surveys[selectedSurveyIndex]}
          setPreviewModalOpen={setPreviewModalOpen}
          theme={theme}
        />
      )}
      {/* 행마다 그리지 않고 페이지에서 한 번만 그린다. */}
      <CertificationTooltips />
    </Container>
  );
}
