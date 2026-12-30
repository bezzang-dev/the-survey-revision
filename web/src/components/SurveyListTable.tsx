import React from 'react';

import styled, { DefaultTheme } from 'styled-components';

import { SurveyAbstractResponse } from '../types/response/Survey';
import { dateFormatUpToDate, formatDDay, getDDay } from '../utils/dateFormat';
import CertificationIconList from './CertificationIconList';
import {
  AuthCell,
  AuthColumn,
  Cell,
  EndDateCell,
  EndDateColumn,
  HeadCell,
  HeadEndDateCell,
  ListTable,
  MOBILE_BREAKPOINT,
  Row,
  TitleColumn,
} from './SurveyList/layout';

const ClickableRow = styled(Row)`
  cursor: pointer;

  &:hover > td,
  &:focus-within > td {
    background-color: ${(props) => props.theme.colors.divider};
  }
`;

const TitleButton = styled.button`
  display: block;
  width: 100%;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  line-height: 1.5;
  text-align: left;
  padding: 0;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${(props) => props.theme.colors.primary};
    outline-offset: 4px;
  }
`;

const TitleText = styled.span`
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
`;

const DDay = styled.span<{ $remainDate: number }>`
  display: block;
  margin-top: 2px;
  font-size: 12px;
  font-weight: 600;
  color: ${(props) => (props.$remainDate === 0 ? props.theme.colors.primary : props.theme.colors.subtle)};
`;

const EndDateText = styled.span`
  display: block;
  font-weight: 600;
`;

/** Shown under the title on small screens, where the end date column is hidden. */
const MobileMeta = styled.span`
  display: none;
  margin-top: 2px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: ${(props) => props.theme.colors.subtle};

  @media screen and (max-width: ${MOBILE_BREAKPOINT}) {
    display: block;
  }
`;

interface SurveyListTableProps {
  surveys: SurveyAbstractResponse[];
  setSelectedSurveyIndex: (arg: number) => void;
  setPreviewModalOpen: (arg: boolean) => void;
  theme: DefaultTheme;
}

export default function SurveyListTable({
  surveys,
  setSelectedSurveyIndex,
  setPreviewModalOpen,
  theme,
}: SurveyListTableProps) {
  const openPreview = (index: number) => {
    setSelectedSurveyIndex(index);
    setPreviewModalOpen(true);
  };

  return (
    <ListTable theme={theme}>
      <colgroup>
        <TitleColumn />
        <AuthColumn />
        <EndDateColumn />
      </colgroup>
      <thead>
        <tr>
          <HeadCell theme={theme}>설문 제목</HeadCell>
          <HeadCell theme={theme}>필수인증</HeadCell>
          <HeadEndDateCell theme={theme}>설문 종료일</HeadEndDateCell>
        </tr>
      </thead>

      <tbody>
        {surveys.map((survey: SurveyAbstractResponse, index: number) => {
          const endDate = dateFormatUpToDate(`${survey.endedDate}`);
          const remainDate = getDDay(survey.endedDate);

          return (
            // 행 전체를 눌러도 열리게 한다. 키보드로는 제목 버튼을 쓴다.
            <ClickableRow key={survey.surveyId} theme={theme} onClick={() => openPreview(index)}>
              <Cell theme={theme}>
                <TitleButton
                  type="button"
                  theme={theme}
                  onClick={(event) => {
                    event.stopPropagation();
                    openPreview(index);
                  }}
                >
                  <TitleText>{survey.title}</TitleText>
                </TitleButton>
                <MobileMeta theme={theme}>
                  마감 {endDate} · {formatDDay(remainDate)}
                </MobileMeta>
              </Cell>
              <AuthCell theme={theme}>
                <CertificationIconList
                  certificationList={survey.certificationTypes}
                  iconSize={22}
                  renderTooltips={false}
                  theme={theme}
                />
              </AuthCell>
              <EndDateCell theme={theme}>
                <EndDateText>{endDate}</EndDateText>
                <DDay theme={theme} $remainDate={remainDate}>
                  {formatDDay(remainDate)}
                </DDay>
              </EndDateCell>
            </ClickableRow>
          );
        })}
      </tbody>
    </ListTable>
  );
}
