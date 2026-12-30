import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { useNavigate } from 'react-router-dom';
import styled, { DefaultTheme } from 'styled-components';

import { useOnClickOutside } from '../../hooks/useOnClickOutside';
import { SurveyAbstractResponse } from '../../types/response/Survey';
import {
  dateFormatUpToMinute,
  formatDDay,
  getDDay,
  getTimeRemaining,
  parseKstDate,
} from '../../utils/dateFormat';
import { DeleteImage } from '../Button/ImageButtons';
import CertificationIconList from '../CertificationIconList';

const MOBILE_BREAKPOINT = '640px';

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 100;
  padding: 24px 16px;
  box-sizing: border-box;
  background-color: rgba(0, 0, 0, 0.6);
  display: flex;
  justify-content: center;
  align-items: center;
`;

const Dialog = styled.div`
  box-sizing: border-box;
  width: min(640px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  border-radius: ${(props) => props.theme.borderRadius};
  background-color: ${(props) => props.theme.colors.container};
  border: 1px solid ${(props) => props.theme.colors.divider};

  @media screen and (max-width: ${MOBILE_BREAKPOINT}) {
    padding: 16px;
    gap: 16px;
  }
`;

const HeaderRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
`;

const TitleGroup = styled.div`
  flex: 1;
  min-width: 0;
`;

const Title = styled.h2`
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.35;
  overflow-wrap: anywhere;
  color: ${(props) => props.theme.colors.default};

  @media screen and (max-width: ${MOBILE_BREAKPOINT}) {
    font-size: 20px;
  }
`;

const Meta = styled.div`
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  color: ${(props) => props.theme.colors.subtle};
`;

const Badge = styled.span<{ $emphasis: boolean }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 999px;
  color: ${(props) => (props.$emphasis ? props.theme.colors.primary : props.theme.colors.subtle)};
  border: 1px solid ${(props) => (props.$emphasis ? props.theme.colors.primary : props.theme.colors.divider)};
`;

const CloseButton = styled.button`
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 999px;
  background: transparent;
  cursor: pointer;
  transition: 200ms background-color ease;

  &:hover {
    background-color: ${(props) => props.theme.colors.button};
  }

  &:focus-visible {
    outline: 2px solid ${(props) => props.theme.colors.primary};
    outline-offset: 2px;
  }

  /* 버튼이 배경을 맡으므로 아이콘 자체의 hover 배경은 끈다. */
  & > svg:hover {
    background-color: transparent;
  }
`;

const Section = styled.section`
  padding-top: 16px;
  border-top: 1px solid ${(props) => props.theme.colors.divider};
`;

const SectionTitle = styled.h3`
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: ${(props) => props.theme.colors.subtle};
`;

const Description = styled.p<{ $empty: boolean }>`
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: ${(props) => (props.$empty ? props.theme.colors.subtle : props.theme.colors.default)};
`;

const JoinButton = styled.button`
  width: 100%;
  height: 48px;
  padding: 0 20px;
  font-size: 16px;
  font-weight: 700;
  border: none;
  border-radius: ${(props) => props.theme.borderRadius};
  color: white;
  background-color: ${(props) => props.theme.colors.primary};
  cursor: pointer;
  transition: 200ms background-color ease;

  &:hover,
  &:disabled {
    background-color: ${(props) => props.theme.colors.prhover};
  }

  &:disabled {
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${(props) => props.theme.colors.default};
    outline-offset: 2px;
  }
`;

interface ModalProps {
  surveyItem: SurveyAbstractResponse;
  setPreviewModalOpen: (arg: boolean) => void;
  theme: DefaultTheme;
}

export default function SurveyPreviewModal({ surveyItem, setPreviewModalOpen, theme }: ModalProps) {
  const remainDate = useMemo(() => getDDay(surveyItem.endedDate), [surveyItem.endedDate]);
  const navigate = useNavigate();
  const titleId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const startTime = parseKstDate(surveyItem.startedDate).getTime();
  const [now, setNow] = useState<number>(Date.now);
  const isSurveyStart = now >= startTime;

  const close = () => setPreviewModalOpen(false);

  useOnClickOutside({
    ref: modalRef,
    handler: close,
  });

  // 열리면 닫기 버튼으로 포커스를 옮기고, 닫히면 모달을 연 요소로 돌려준다.
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    return () => {
      if (previousFocus && document.contains(previousFocus)) {
        previousFocus.focus();
      }
    };
  }, []);

  // Esc로 닫고, Tab은 모달 안에서만 돈다.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPreviewModalOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !modalRef.current) {
        return;
      }
      const focusable = Array.from(modalRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !modalRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !modalRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [setPreviewModalOpen]);

  // TODO: 본인이 만든 설문이면 수정 페이지로 이동 시켜주기
  useEffect(() => {
    if (isSurveyStart) {
      return undefined;
    }
    // 다른 탭에 있으면 1초보다 늦게 실행될 수 있어 남은 시간을 세지 않고 매번 현재 시각과 비교한다.
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isSurveyStart]);

  const getButtonText = () => {
    if (isSurveyStart) {
      return '설문 조사 참여하기';
    }
    const { days, hours, minutes, seconds } = getTimeRemaining(startTime - now);
    return `${days > 0 ? `${days}일 ` : ''}${hours > 0 ? `${hours}시 ` : ''}${minutes > 0 ? `${minutes}분 ` : ''}${
      seconds > 0 ? `${seconds}초 ` : ''
    }이후 참여가능`;
  };

  const hasDescription = (surveyItem.description ?? '').trim().length > 0;

  return (
    <Overlay>
      <Dialog ref={modalRef} theme={theme} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <HeaderRow>
          <TitleGroup>
            <Title id={titleId} theme={theme}>
              {surveyItem.title}
            </Title>
            <Meta theme={theme}>
              <span>마감 {dateFormatUpToMinute(`${surveyItem.endedDate}`)}</span>
              <Badge theme={theme} $emphasis={remainDate === 0}>
                {formatDDay(remainDate)}
              </Badge>
              {!isSurveyStart && (
                <Badge theme={theme} $emphasis={false}>
                  시작 전
                </Badge>
              )}
            </Meta>
          </TitleGroup>
          <CloseButton
            ref={closeButtonRef}
            type="button"
            aria-label="닫기"
            data-testid="closeModal"
            theme={theme}
            onClick={close}
          >
            <DeleteImage aria-hidden theme={theme} />
          </CloseButton>
        </HeaderRow>

        <Section theme={theme}>
          <SectionTitle theme={theme}>설명</SectionTitle>
          <Description theme={theme} $empty={!hasDescription}>
            {hasDescription ? surveyItem.description : '설명이 없습니다.'}
          </Description>
        </Section>

        <Section theme={theme}>
          <SectionTitle theme={theme}>필수 인증</SectionTitle>
          <CertificationIconList
            certificationList={surveyItem.certificationTypes}
            iconSize={20}
            showLabel
            renderTooltips={false}
            theme={theme}
          />
        </Section>

        <JoinButton
          type="button"
          theme={theme}
          disabled={!isSurveyStart}
          onClick={() => navigate(`/survey/${surveyItem.surveyId}`)}
        >
          {getButtonText()}
        </JoinButton>
      </Dialog>
    </Overlay>
  );
}
