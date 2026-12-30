import React from 'react';

import styled, { DefaultTheme } from 'styled-components';

import { Icons } from '../assets/svg';
import { AuthLabel } from '../types/labels';
import { CertificationType } from '../types/request';

const Kakao = styled(Icons.KAKAO)`
  flex-shrink: 0;
  filter: invert(${(props) => props.theme.iconInvert});
`;

const Google = styled(Icons.GOOGLE)`
  flex-shrink: 0;
  filter: invert(${(props) => props.theme.iconInvert});
`;

const Webmail = styled(Icons.WEBMAIL)`
  flex-shrink: 0;
  filter: invert(${(props) => props.theme.iconInvert});
`;

const Naver = styled(Icons.NAVER)`
  flex-shrink: 0;
  filter: invert(${(props) => props.theme.iconInvert});
`;

const IdentityCard = styled(Icons.ID)`
  flex-shrink: 0;
  filter: invert(${(props) => props.theme.iconInvert});
`;

const DriverLicense = styled(Icons.DRIVER_LICENSE)`
  flex-shrink: 0;
  filter: invert(${(props) => props.theme.iconInvert});
`;

const AuthNone = styled(Icons.FREE)`
  flex-shrink: 0;
  filter: invert(${(props) => props.theme.iconInvert});
`;

// 연결된 입력이 없는 글자라서 label이 아니라 span으로 둔다. 설문 만들기 화면에서는 label 안에 들어간다.
const Label = styled.span``;

const toNumber = (label: CertificationType | string): number =>
  typeof label === 'string' ? CertificationType[label as keyof typeof CertificationType] : label;

const getLabelText = (label: number): AuthLabel => {
  switch (label) {
    case CertificationType.KAKAO:
      return AuthLabel.KAKAO;
    case CertificationType.NAVER:
      return AuthLabel.NAVER;
    case CertificationType.GOOGLE:
      return AuthLabel.GOOGLE;
    case CertificationType.WEBMAIL:
      return AuthLabel.WEBMAIL;
    case CertificationType.DRIVER_LICENSE:
      return AuthLabel.DRIVER_LICENSE;
    case CertificationType.IDENTITY_CARD:
      return AuthLabel.IDENTITY_CARD;
    default:
      return AuthLabel.NONE;
  }
};

const ICONS: Record<number, { Icon: typeof Kakao; tooltipId: string }> = {
  [CertificationType.NONE]: { Icon: AuthNone, tooltipId: 'none' },
  [CertificationType.KAKAO]: { Icon: Kakao, tooltipId: 'kakao' },
  [CertificationType.NAVER]: { Icon: Naver, tooltipId: 'naver' },
  [CertificationType.GOOGLE]: { Icon: Google, tooltipId: 'google' },
  [CertificationType.WEBMAIL]: { Icon: Webmail, tooltipId: 'webmail' },
  [CertificationType.DRIVER_LICENSE]: { Icon: DriverLicense, tooltipId: 'driver-license' },
  [CertificationType.IDENTITY_CARD]: { Icon: IdentityCard, tooltipId: 'identification-card' },
};

interface CertificationProps {
  label: CertificationType;
  iconOption: boolean;
  theme: DefaultTheme;
  /** Width and height of the icon in px. */
  size?: number;
  /** Hides the icon from screen readers when the name is shown next to it. */
  decorative?: boolean;
}

export default function Certification({ label, iconOption, theme, size = 27, decorative = false }: CertificationProps) {
  const value = toNumber(label);
  const labelText = getLabelText(value);

  if (!iconOption) {
    return <Label>{labelText}</Label>;
  }

  const { Icon, tooltipId } = ICONS[value] ?? ICONS[CertificationType.NONE];

  return (
    <Icon
      theme={theme}
      width={size}
      height={size}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : labelText}
      aria-hidden={decorative || undefined}
      data-tooltip-id={tooltipId}
    />
  );
}

Certification.defaultProps = {
  size: 27,
  decorative: false,
};
