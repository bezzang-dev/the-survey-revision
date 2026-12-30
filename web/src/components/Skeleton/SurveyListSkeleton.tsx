import React from 'react';

import styled, { DefaultTheme } from 'styled-components';

import { NumberUtils } from '../../utils/NumberUtils';
import {
  AuthCell,
  AuthColumn,
  Cell,
  EndDateCell,
  EndDateColumn,
  HeadCell,
  HeadEndDateCell,
  ListTable,
  Row,
  TitleColumn,
} from '../SurveyList/layout';
import { skeletonKeyframes } from './Animation';

const Bar = styled.span<{ $width: string }>`
  display: inline-block;
  width: ${(props) => props.$width};
  max-width: 100%;
  height: 16px;
  vertical-align: middle;
  border-radius: 4px;
  background-color: ${(props) => props.theme.colors.divider};
  background-image: linear-gradient(
    90deg,
    ${(props) => props.theme.colors.divider},
    ${(props) => props.theme.colors.background},
    ${(props) => props.theme.colors.divider}
  );
  background-repeat: no-repeat;
  background-size: 1000px 100%;
  animation: ${skeletonKeyframes} 1300ms ease-out infinite;
`;

interface SkeletonProps {
  numOfSurveyRow: number;
  theme: DefaultTheme;
}

export default function SurveyListSkeleton({ numOfSurveyRow, theme }: SkeletonProps) {
  return (
    <ListTable theme={theme} aria-busy="true">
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
        {NumberUtils.range(numOfSurveyRow).map((index: number) => (
          <Row key={index}>
            <Cell theme={theme}>
              <Bar theme={theme} $width="60%" />
            </Cell>
            <AuthCell theme={theme}>
              <Bar theme={theme} $width="64px" />
            </AuthCell>
            <EndDateCell theme={theme}>
              <Bar theme={theme} $width="88px" />
            </EndDateCell>
          </Row>
        ))}
      </tbody>
    </ListTable>
  );
}
