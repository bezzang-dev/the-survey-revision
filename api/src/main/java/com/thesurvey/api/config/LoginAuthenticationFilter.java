package com.thesurvey.api.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.thesurvey.api.domain.User;
import com.thesurvey.api.dto.request.user.UserLoginRequestDto;
import com.thesurvey.api.exception.ErrorMessage;
import com.thesurvey.api.service.mapper.UserMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;

/**
 * Handles JSON login requests.
 *
 * <p>This filter is created manually, so Spring Security does not inject the session collaborators
 * that {@code formLogin()} would have set. Both have to be configured here: without the repository
 * the login is lost after the response, and without the strategy the session id is not renewed.
 */
@Slf4j
public class LoginAuthenticationFilter extends UsernamePasswordAuthenticationFilter {

    private final ObjectMapper objectMapper;
    private final UserMapper userMapper;

    public LoginAuthenticationFilter(AuthenticationManager authenticationManager, ObjectMapper objectMapper, UserMapper userMapper) {
        super(authenticationManager);
        this.objectMapper = objectMapper;
        this.userMapper = userMapper;

        setSecurityContextRepository(new HttpSessionSecurityContextRepository());
        setSessionAuthenticationStrategy(new ChangeSessionIdAuthenticationStrategy());
        setAuthenticationSuccessHandler(this::writeUser);
        setAuthenticationFailureHandler(this::writeInvalidCredentials);
    }

    @Override
    public Authentication attemptAuthentication(HttpServletRequest request, HttpServletResponse response) {
        UserLoginRequestDto userLoginRequestDto;
        try {
            userLoginRequestDto = objectMapper.readValue(request.getInputStream(), UserLoginRequestDto.class);
        } catch (IOException e) {
            log.warn("Failed to parse login request: {}", e.getMessage());
            writeText(response, HttpServletResponse.SC_BAD_REQUEST, ErrorMessage.INVALID_REQUEST);
            // null tells the parent filter that the response has already been handled.
            return null;
        }

        UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
                userLoginRequestDto.getEmail(), userLoginRequestDto.getPassword());
        return getAuthenticationManager().authenticate(authToken);
    }

    private void writeUser(HttpServletRequest request, HttpServletResponse response,
                           Authentication authentication) throws IOException {
        User user = (User) authentication.getPrincipal();
        log.info("Authentication successful for user ID: {}", user.getUserId());

        response.setStatus(HttpServletResponse.SC_OK);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(objectMapper.writeValueAsString(userMapper.toUserResponseDto(user)));
    }

    private void writeInvalidCredentials(HttpServletRequest request, HttpServletResponse response,
                                         AuthenticationException failed) {
        log.warn("Authentication failed: {}", failed.getClass().getSimpleName());
        writeText(response, HttpServletResponse.SC_UNAUTHORIZED, ErrorMessage.INVALID_CREDENTIALS);
    }

    private void writeText(HttpServletResponse response, int status, ErrorMessage message) {
        response.setStatus(status);
        response.setContentType(MediaType.TEXT_PLAIN_VALUE);
        response.setCharacterEncoding("UTF-8");
        try {
            response.getWriter().write(message.getMessage());
        } catch (IOException e) {
            log.warn("Failed to write login response: {}", e.getMessage());
        }
    }
}
