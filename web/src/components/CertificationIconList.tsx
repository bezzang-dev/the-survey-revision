import React from 'react';

import { Tooltip } from 'react-tooltip';
import styled, { DefaultTheme } from 'styled-components';

import { CertificationType } from '../types/request';
import Certification from './Certification';

const Container = styled.div<{ width?: string; minWidth?: string }>`
  min-width: ${(props) => props.minWidth ?? '0'};
  width: ${(props) => props.width ?? 'auto'};
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
`;

const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  border-radius: 999px;
  color: ${(props) => props.theme.colors.subtle};
  background-color: ${(props) => props.theme.colors.background};
  border: 1px solid ${(props) => props.theme.colors.divider};
`;

const LabeledChip = styled(Chip)`
  color: ${(props) => props.theme.colors.default};
`;

export const NO_CERTIFICATION_TEXT = '제한 없음';

/**
 * Tooltips for the icons. Render them once per page: every icon on the page finds them by `data-tooltip-id`.
 */
export function CertificationTooltips() {
  return (
    <>
      <Tooltip id="kakao" place="top">
        카카오 계정
      </Tooltip>
      <Tooltip id="naver" place="top">
        네이버 계정
      </Tooltip>
      <Tooltip id="google" place="top">
        구글 계정
      </Tooltip>
      <Tooltip id="webmail" place="top">
        학교 웹메일
      </Tooltip>
      <Tooltip id="driver-license" place="top">
        운전면허
      </Tooltip>
      <Tooltip id="identification-card" place="top">
        신분증
      </Tooltip>
      <Tooltip id="none" place="top">
        제한없음
      </Tooltip>
    </>
  );
}

const toNumber = (label: CertificationType | string): number =>
  typeof label === 'string' ? CertificationType[label as keyof typeof CertificationType] : label;

interface CertificationIconListProps {
  certificationList: Array<CertificationType>;
  theme: DefaultTheme;
  width?: string;
  minWidth?: string;
  /** Size of each icon in px. */
  iconSize?: number;
  /** Shows the name next to each icon. */
  showLabel?: boolean;
  /** Set to false when the page renders `CertificationTooltips` once by itself. */
  renderTooltips?: boolean;
}

export default function CertificationIconList({
  certificationList,
  theme,
  width,
  minWidth,
  iconSize = 27,
  showLabel = false,
  renderTooltips = true,
}: CertificationIconListProps) {
  const certifications = certificationList.filter((label) => toNumber(label) !== CertificationType.NONE);

  const renderItem = (label: CertificationType) => {
    if (showLabel) {
      return (
        <LabeledChip key={label} theme={theme}>
          <Certification label={label} iconOption size={iconSize} decorative theme={theme} />
          <Certification label={label} iconOption={false} theme={theme} />
        </LabeledChip>
      );
    }
    return <Certification key={label} label={label} iconOption size={iconSize} theme={theme} />;
  };

  return (
    <Container width={width} minWidth={minWidth} theme={theme}>
      {certifications.length === 0 ? (
        <Chip theme={theme}>{NO_CERTIFICATION_TEXT}</Chip>
      ) : (
        certifications.map(renderItem)
      )}
      {renderTooltips && <CertificationTooltips />}
    </Container>
  );
}

CertificationIconList.defaultProps = {
  width: undefined,
  minWidth: undefined,
  iconSize: 27,
  showLabel: false,
  renderTooltips: true,
};
