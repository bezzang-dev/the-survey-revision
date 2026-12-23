import React, { useEffect, useLayoutEffect, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { useStore } from 'react-redux';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';

import { setSessionExpiredHandler } from './api/axios';
import GlobalStyle from './components/GlobalStyle';
import { AlertModal } from './components/Modal';
import ProtectedRoute from './contexts/ProtectedRoute';
import { useTheme } from './hooks/useTheme';
import { RootState } from './reducers';
import LoginPage from './routes/LoginPage';
import MainPage from './routes/MainPage';
import AuthenticationPage from './routes/MyPages/AuthenticationPage';
import AuthListPage from './routes/MyPages/AuthListPage';
import ProfilePage from './routes/MyPages/ProfilePage';
import SurveyResultPage from './routes/MyPages/SurveyResultPage';
import NotFound from './routes/NotFound';
import RegisterPage from './routes/RegisterPage';
import SurveyFormPage from './routes/SurveyPages/SurveyFormPage';
import SurveyListPage from './routes/SurveyPages/SurveyListPage';
import SurveyLoginRequiredPage from './routes/SurveyPages/SurveyLoginRequiredPage';
import SurveyPage from './routes/SurveyPages/SurveyPage';
import { clearSession } from './utils/UserUtils';

function App() {
  const [theme] = useTheme();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const store = useStore<RootState>();
  const [isSessionExpired, setIsSessionExpired] = useState<boolean>(false);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      // 동시에 보낸 요청이나 재시도가 뒤늦게 401을 받아도 한 번만 처리한다.
      if (store.getState().header.isLoggedIn) {
        navigate('/login', { replace: true });
        setIsSessionExpired(true);
      }
    });
    return () => setSessionExpiredHandler(() => {});
  }, [navigate, store]);

  // 로그인 화면으로 옮긴 뒤에 지운다. 먼저 지우면 ProtectedRoute도 함께 이동해 방문 기록이 두 번 쌓인다.
  // 로그인 화면이 로그인된 상태로 잠깐 보이지 않도록 화면을 그리기 전에 실행한다.
  useLayoutEffect(() => {
    if (isSessionExpired) {
      clearSession(queryClient, store.dispatch);
    }
  }, [isSessionExpired, queryClient, store]);

  return (
    <ThemeProvider theme={theme}>
      <GlobalStyle />
      <Routes>
        <Route path="/" element={<MainPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/survey" element={<SurveyListPage />} />
        <Route
          path="/survey/:id"
          element={
            <ProtectedRoute>
              <SurveyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/survey/form"
          element={
            <ProtectedRoute>
              <SurveyFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/survey/login-required"
          element={
            <ProtectedRoute>
              <SurveyLoginRequiredPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/mypage"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/mypage/auth-list"
          element={
            <ProtectedRoute>
              <AuthListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/mypage/authentication"
          element={
            <ProtectedRoute>
              <AuthenticationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/mypage/survey-result"
          element={
            <ProtectedRoute>
              <SurveyResultPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/report"
          element={
            <ProtectedRoute>
              <SurveyResultPage />
            </ProtectedRoute>
          }
        />
        <Route path="/*" element={<NotFound />} />
      </Routes>
      {isSessionExpired && (
        <AlertModal
          theme={theme}
          title="로그인 만료"
          level="INFO"
          text="로그인이 만료됐어요. 다시 로그인해주세요."
          buttonText="확인"
          onClose={() => setIsSessionExpired(false)}
        />
      )}
    </ThemeProvider>
  );
}

export default App;
