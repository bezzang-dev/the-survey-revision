package com.thesurvey.api.util;

import com.thesurvey.api.domain.User;
import com.thesurvey.api.exception.ErrorMessage;
import com.thesurvey.api.exception.mapper.NotFoundExceptionMapper;
import com.thesurvey.api.exception.mapper.UnauthorizedRequestExceptionMapper;
import com.thesurvey.api.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class UserUtil {

    private final UserRepository userRepository;

    /**
     * A session holds the user who logged in. Look that user up by ID: a name can be registered again
     * after its owner has left, and an old session must not open the new account.
     */
    public User getUserFromAuthentication(Authentication authentication) {
        if (authentication.getPrincipal() instanceof User loggedInUser) {
            return userRepository.findById(loggedInUser.getUserId())
                    .orElseThrow(() -> new UnauthorizedRequestExceptionMapper(ErrorMessage.UNAUTHORIZED_REQUEST));
        }
        String name = authentication.getName();
        return userRepository.findByName(name)
                .orElseThrow(() -> new NotFoundExceptionMapper(ErrorMessage.USER_NAME_NOT_FOUND, name));
    }

    public Long getUserIdFromAuthentication(Authentication authentication) {
        return getUserFromAuthentication(authentication).getUserId();
    }
}
