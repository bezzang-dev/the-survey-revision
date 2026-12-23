import { QueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { NavigateFunction } from 'react-router-dom';
import { AnyAction, Dispatch } from 'redux';

import axios from '../api/axios';
import { requests } from '../api/request';
import { setLoggedIn, setSubPageOpen } from '../types/header';
import { UserResponse } from '../types/response/User';
import {
  setAuthDriver,
  setAuthGoogle,
  setAuthIdentity,
  setAuthKakao,
  setAuthNaver,
  setAuthWebMail,
} from '../types/surveyAuth';
import {
  setUserId,
  setUserEmail,
  setUserName,
  setUserAddress,
  setUserPoint,
  setPhoneNumber,
  setUserProfileImage,
} from '../types/user';

/**
 * if we complete logged in this service, userData update in userInformatonReducer
 * @param data : UserInformation list [point, email, name, phoneNumber, address, profileImage]
 * @param dispatch : Function for updating information on react-redux
 */
type UserStatePayload = UserResponse & {
  point?: string | number | null;
};

export const setUserInformation = (userdata: UserStatePayload, dispatch: Dispatch<AnyAction>) => {
  dispatch(setUserId(userdata.authorId));
  dispatch(setUserPoint(userdata.point === undefined || userdata.point === null ? '0' : userdata.point.toString()));
  dispatch(setUserEmail(userdata.email));
  dispatch(setUserName(userdata.name));
  dispatch(setPhoneNumber(userdata.phoneNumber));
  dispatch(setUserAddress(userdata.address ?? ''));
  dispatch(setUserProfileImage(userdata.profileImage ?? ''));
};

// 마이페이지 이동시 사용자 정보 조회 및 업데이트.
export const updateUserInformation = async (dispatch: Dispatch<AnyAction>, navigate: NavigateFunction) => {
  try {
    const res = await axios.get<UserResponse>(requests.getUserProfile);
    setUserInformation(res.data, dispatch);
    navigate('/mypage');
  } catch (error) {
    // 세션 만료(401)는 axios.ts에서 로그인 화면으로 보낸다.
    if (!isAxiosError(error) || error.response?.status !== 401) {
      navigate('/mypage', { state: { isProfileOutdated: true } });
    }
  }
};

// if we logout in this service, initialize userData in local.
export const clearUserInformation = (dispatch: Dispatch<AnyAction>) => {
  // initialize user information.
  dispatch(setUserId(0));
  dispatch(setUserEmail(''));
  dispatch(setUserName(''));
  dispatch(setPhoneNumber(''));
  dispatch(setUserAddress(''));
  dispatch(setUserPoint(''));
  dispatch(setUserProfileImage(''));

  // initialize user authentication List
  dispatch(setAuthKakao(false));
  dispatch(setAuthGoogle(false));
  dispatch(setAuthNaver(false));
  dispatch(setAuthDriver(false));
  dispatch(setAuthIdentity(false));
  dispatch(setAuthWebMail(false));
};

// 로그아웃하거나 세션이 끝났을 때 이 브라우저에 남은 사용자 정보를 지운다.
export const clearSession = (queryClient: QueryClient, dispatch: Dispatch<AnyAction>) => {
  queryClient.clear();
  dispatch(setLoggedIn(false));
  dispatch(setSubPageOpen(false));
  clearUserInformation(dispatch);
};
