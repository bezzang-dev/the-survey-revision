import React, { useState } from 'react';

import { isAxiosError } from 'axios';
import { useSelector, useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import styled from 'styled-components';

import axios from '../../api/axios';
import { requests } from '../../api/request';
import { Icons } from '../../assets/svg/index';
import Header from '../../components/Header';
import { AlertModal } from '../../components/Modal';
import GifticonPurchaseModal from '../../components/Modal/GifticonPurchaseModal';
import { useTheme } from '../../hooks/useTheme';
import { RootState } from '../../reducers';
import { setSubPageOpen } from '../../types/header';
import { UserUpdateRequest } from '../../types/request';
import { UserAuthListResponse, UserResponse } from '../../types/response/User';
import { initializeAuthList } from '../../utils/authService';
import { setUserInformation } from '../../utils/UserUtils';
import { PASSWORD_RULE, isEmptyString, validatePassword, validatePhoneNumber } from '../../utils/validate';

const PencilImage = styled(Icons.PENCIL).attrs({
  width: 30,
  height: 30,
})`
  border: none;
  width: 25px;
  height: 100%;
  padding: 1vh;
  margin-left: 1vh;
  border-radius: 14px;
  cursor: pointer;
  background-color: ${(props) => props.theme.colors.inputBackground};
  transition: 200ms background ease;

  &:hover {
    background-color: ${(props) => props.theme.colors.btnhover};
  }
`;

const ArrowImage = styled(Icons.ARROW).attrs({
  width: 30,
  height: 30,
})`
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  padding: 1.5vh;
  border-radius: 30px;
  cursor: pointer;
  transition: 200ms background ease;

  &:hover {
    background-color: ${(props) => props.theme.colors.btnhover};
  }
`;

const Container = styled.div`
  width: 100%;
  min-height: 100dvh;
  background-color: ${(props) => props.theme.colors.container};
`;

const MypageContainer = styled.div`
  box-sizing: border-box;
  padding: clamp(20px, 5vw, 48px);
  min-height: calc(100dvh - 70px);
  background-color: ${(props) => props.theme.colors.container};
`;

const ContainerBox = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
`;

const Input = styled.input`
  max-width: 50vw;
  min-width: 5vw;
  padding: 1.3vh;
  margin-top: 10px;
  margin-bottom: 10px;
  border: none;
  border-radius: 10px;
  font-size: 1.8vh;
  font-weight: 600;
  color: ${(props) => props.theme.colors.default};
  background-color: ${(props) => props.theme.colors.button};
  cursor: auto;
  text-overflow: ellipsis;
`;

const MyPageTitle = styled.span`
  text-align: left;
  font-size: calc(2vh + 2vmin);
  font-weight: 900;
  margin-bottom: 2vh;
  color: ${(props) => props.theme.colors.default};
`;

const FontText = styled.span`
  text-align: left;
  font-size: 2.4vh;
  font-weight: 900;
  margin-right: 3vw;
  min-width: 80px;
  max-width: 20vw;
  width: 140px;
  color: ${(props) => props.theme.colors.default};
`;

const ReplacePagetext = styled.span`
  border: none;
  text-align: left;
  font-size: 2.5vh;
  font-weight: 900;
  width: 170px;
  color: ${(props) => props.theme.colors.default};
`;

const PurchaseButton = styled.button`
  margin-left: 1vw;
  display: flex;
  padding: 1.3vh;
  border: none;
  border-radius: 10px;
  font-size: 1.8vh;
  font-weight: 600;
  color: white;
  background-color: ${(props) => props.theme.colors.primary};
  border: none;
  border-radius: ${(props) => props.theme.borderRadius};
  cursor: pointer;
  align-items: center;
  transition: 200ms background ease;

  &:hover {
    background-color: ${(props) => props.theme.colors.prhover};
  }
`;

/**
 * This function is Replaced value with phoneNumber format.
 * example)) 01012341234 => 010-1234-1234
 * @param value : it is phoneNumer only number[0-9].
 * @returns phoneNumber format string.
 */
const formatPhoneNumber = (value: string): string => {
  const phoneNumber = value.replace(/[^0-9]/g, '');
  if (phoneNumber.length >= 10) {
    return phoneNumber.replace(/(\d{3})(\d{3,4})(\d{4})/, '$1-$2-$3');
  }
  return phoneNumber;
};

type ProfileDraft = Pick<UserUpdateRequest, 'password' | 'phoneNumber' | 'address'>;

interface AlertMessage {
  title: string;
  text: string;
}

export default function ProfilePage() {
  const [theme, toggleTheme] = useTheme();
  const navigate = useNavigate();
  const [editable, setEditable] = useState<Partial<Record<keyof ProfileDraft, boolean>>>({});
  const location = useLocation();
  const [alertMessage, setAlertMessage] = useState<AlertMessage | null>(
    location.state?.isProfileOutdated
      ? { title: '개인정보 조회 오류', text: '최신 정보를 불러오지 못했어요. 마지막으로 확인한 정보를 보여드려요.' }
      : null
  );
  const [showPurchaseModal, setShowPurchaseModal] = useState<boolean>(false);
  const userState = useSelector((state: RootState) => state.userInformation);
  // 사용자가 고친 값만 담는다. 저장된 값은 userState에 있다.
  const [draft, setDraft] = useState<ProfileDraft>({});
  const dispatch = useDispatch();

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setDraft((prev) => ({ ...prev, [name]: name === 'phoneNumber' ? value.replace(/-/g, '') : value }));
  };

  /**
   * Returns only the fields that differ from the saved profile. The server never sends the password,
   * so any typed password counts as a change.
   */
  const getChanges = (): ProfileDraft => {
    const changes: ProfileDraft = {};
    if (draft.password) {
      changes.password = draft.password;
    }
    if (draft.phoneNumber !== undefined && draft.phoneNumber !== userState.phoneNumber) {
      changes.phoneNumber = draft.phoneNumber;
    }
    if (draft.address !== undefined && draft.address !== userState.address) {
      changes.address = draft.address;
    }
    return changes;
  };

  /** Returns why the changes cannot be saved, or an empty string. */
  const getChangesError = ({ password, phoneNumber, address }: ProfileDraft): string => {
    if (password !== undefined && !validatePassword(password)) {
      return `비밀번호는 ${PASSWORD_RULE}`;
    }
    if (phoneNumber !== undefined && !validatePhoneNumber(phoneNumber)) {
      return '전화번호를 다시 확인해주세요.';
    }
    if (address !== undefined && isEmptyString(address.trim())) {
      return '주소는 비워 둘 수 없어요.';
    }
    return '';
  };

  /**
   * Toggle whether the field can be edited. An invalid value keeps the field open.
   * @param name : name of the editable field
   */
  const handleEditTextClick = (name: keyof ProfileDraft) => {
    const errorText = editable[name] ? getChangesError({ [name]: getChanges()[name] }) : '';
    if (errorText) {
      setAlertMessage({ title: '개인정보 수정오류', text: errorText });
    } else {
      setEditable((prev) => ({ ...prev, [name]: !prev[name] }));
    }
  };

  const saveProfile = async () => {
    const changes = getChanges();
    if (Object.keys(changes).length === 0) {
      setAlertMessage({ title: '개인정보 저장', text: '변경한 내용이 없어요.' });
      return;
    }

    const errorText = getChangesError(changes);
    if (errorText) {
      setAlertMessage({ title: '개인정보 수정오류', text: errorText });
      return;
    }

    try {
      const res = await axios.patch<UserResponse>(requests.updateUserProfile, changes);
      setUserInformation(res.data, dispatch);
      setDraft({});
      setEditable({});
      setAlertMessage({ title: '개인정보 저장', text: '개인정보를 저장했어요.' });
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (status === 401) {
        // axios.ts에서 로그인 화면으로 보낸다.
        return;
      }
      setAlertMessage({
        title: '개인정보 저장 오류',
        text: status === 400 ? '입력한 내용을 다시 확인해주세요.' : '저장하지 못했어요. 잠시 후 다시 시도해주세요.',
      });
    }
  };

  const navigateAuthListPage = () => {
    dispatch(setSubPageOpen(false));
    axios
      .get<UserAuthListResponse>(requests.getUserAuthList)
      .then((getAuthListResponse) => {
        if (getAuthListResponse.status === 200) {
          initializeAuthList(getAuthListResponse.data, dispatch);
          navigate('../mypage/auth-list');
        }
      })
      .catch(() => {});
  };

  const navigateSurveyListPage = () => {
    navigate('../mypage/survey-result');
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
  };

  // containerBox list
  const myProfileInformation = [
    {
      number: 1,
      title: '포인트',
      name: 'point',
      type: 'point',
      information: userState.point,
      isDisabled: false,
    },
    {
      number: 2,
      title: '이메일',
      name: 'email',
      type: 'email',
      information: userState.email,
      isDisabled: false,
    },
    {
      number: 3,
      title: '이름',
      name: 'name',
      type: 'text',
      information: userState.name,
      disabled: false,
    },
    {
      number: 4,
      title: '비밀번호',
      name: 'password',
      type: 'password',
      information: draft.password ?? '',
      placeholder: '변경할 때만 입력해주세요',
      isDisabled: editable.password,
    },
    {
      number: 5,
      title: '전화번호',
      name: 'phoneNumber',
      type: 'text',
      information: formatPhoneNumber(draft.phoneNumber ?? userState.phoneNumber),
      maxLength: 13,
      isDisabled: editable.phoneNumber,
    },
    {
      number: 6,
      title: '주소',
      name: 'address',
      type: 'text',
      information: draft.address ?? userState.address,
      placeholder: '주소를 입력해주세요',
      maxLength: 100,
      isDisabled: editable.address,
    },
  ];

  return (
    <Container theme={theme}>
      <Header theme={theme} toggleTheme={toggleTheme} onSaveProfile={saveProfile} />
      <MypageContainer theme={theme}>
        <Form onSubmit={handleSubmit}>
          <MyPageTitle theme={theme}>마이페이지</MyPageTitle>
          {alertMessage && (
            <AlertModal
              theme={theme}
              title={alertMessage.title}
              level="INFO"
              text={alertMessage.text}
              buttonText="확인"
              onClose={() => setAlertMessage(null)}
            />
          )}
          {myProfileInformation.map(
            ({ number, title, name, type, information, placeholder, maxLength, isDisabled }) => (
              <ContainerBox key={number} theme={theme}>
                <FontText theme={theme}>{title}</FontText>
                <Input
                  type={type}
                  name={name}
                  value={information}
                  onChange={handleInputChange}
                  placeholder={placeholder}
                  theme={theme}
                  disabled={!isDisabled}
                  maxLength={maxLength}
                  style={{ width: `${((information || placeholder || '').length + 1) * 15}px` }}
                />
                {title === '포인트' ? (
                  <PurchaseButton onClick={() => setShowPurchaseModal(true)} theme={theme}>
                    기프티콘 구매
                  </PurchaseButton>
                ) : undefined}
                {!(title === '포인트' || title === '이메일' || title === '이름') ? (
                  <PencilImage
                    type="submit"
                    theme={theme}
                    title={!isDisabled ? '수정하기' : '수정완료'}
                    onClick={() => handleEditTextClick(name as keyof ProfileDraft)}
                  />
                ) : undefined}
              </ContainerBox>
            )
          )}
          <ContainerBox style={{ marginTop: '10vh' }}>
            <ReplacePagetext theme={theme}>인증정보 목록</ReplacePagetext>
            <ArrowImage theme={theme} onClick={navigateAuthListPage} />
          </ContainerBox>

          <ContainerBox style={{ marginTop: '20px' }}>
            <ReplacePagetext theme={theme}>설문 결과 조회</ReplacePagetext>
            <ArrowImage theme={theme} onClick={navigateSurveyListPage} />
          </ContainerBox>
        </Form>

        {showPurchaseModal && <GifticonPurchaseModal setPurchaseModalOpen={setShowPurchaseModal} theme={theme} />}
      </MypageContainer>
    </Container>
  );
}
