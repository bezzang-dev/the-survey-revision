import styled from 'styled-components';

/**
 * Layout shared by the survey list and its skeleton, so that the page does not jump when the list arrives.
 */

export const MOBILE_BREAKPOINT = '640px';
const ROW_RADIUS = '12px';

export const ListLayout = styled.div`
  box-sizing: border-box;
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: clamp(16px, 3vw, 32px) clamp(12px, 3vw, 24px) 16px;
`;

export const ListTable = styled.table`
  width: 100%;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0 8px;
`;

export const TitleColumn = styled.col``;

export const AuthColumn = styled.col`
  width: 200px;

  @media screen and (max-width: ${MOBILE_BREAKPOINT}) {
    width: 120px;
  }
`;

export const EndDateColumn = styled.col`
  width: 140px;

  @media screen and (max-width: ${MOBILE_BREAKPOINT}) {
    display: none;
  }
`;

export const HeadCell = styled.th`
  padding: 0 16px 4px;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  color: ${(props) => props.theme.colors.subtle};
`;

export const HeadEndDateCell = styled(HeadCell)`
  text-align: right;

  @media screen and (max-width: ${MOBILE_BREAKPOINT}) {
    display: none;
  }
`;

export const Row = styled.tr``;

export const Cell = styled.td`
  box-sizing: border-box;
  height: 64px;
  padding: 12px 16px;
  vertical-align: middle;
  font-size: 15px;
  color: ${(props) => props.theme.colors.default};
  background-color: ${(props) => props.theme.colors.background};
  border-top: 1px solid ${(props) => props.theme.colors.divider};
  border-bottom: 1px solid ${(props) => props.theme.colors.divider};
  transition: background-color 150ms ease;

  &:first-child {
    border-left: 1px solid ${(props) => props.theme.colors.divider};
    border-top-left-radius: ${ROW_RADIUS};
    border-bottom-left-radius: ${ROW_RADIUS};
  }

  &:last-child {
    border-right: 1px solid ${(props) => props.theme.colors.divider};
    border-top-right-radius: ${ROW_RADIUS};
    border-bottom-right-radius: ${ROW_RADIUS};
  }
`;

export const AuthCell = styled(Cell)`
  border-left: 1px solid ${(props) => props.theme.colors.divider};

  /* 종료일 열은 숨겨져도 DOM에서는 여전히 :last-child라서, 이 셀이 행의 오른쪽 끝을 직접 마무리한다. */
  @media screen and (max-width: ${MOBILE_BREAKPOINT}) {
    border-right: 1px solid ${(props) => props.theme.colors.divider};
    border-top-right-radius: ${ROW_RADIUS};
    border-bottom-right-radius: ${ROW_RADIUS};
  }
`;

export const EndDateCell = styled(Cell)`
  text-align: right;
  font-variant-numeric: tabular-nums;

  @media screen and (max-width: ${MOBILE_BREAKPOINT}) {
    display: none;
  }
`;
