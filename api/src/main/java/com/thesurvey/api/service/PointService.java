package com.thesurvey.api.service;

import java.time.LocalDateTime;
import java.time.ZoneId;

import com.thesurvey.api.domain.PointHistory;
import com.thesurvey.api.domain.User;
import com.thesurvey.api.exception.ErrorMessage;
import com.thesurvey.api.exception.mapper.BadRequestExceptionMapper;
import com.thesurvey.api.repository.PointHistoryRepository;
import com.thesurvey.api.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The only place that changes a user's points.
 */
@Service
@RequiredArgsConstructor
public class PointService {

    private final UserRepository userRepository;

    private final PointHistoryRepository pointHistoryRepository;

    /**
     * Adds {@code amount} (negative to spend) in the database itself and records it.
     * {@code user.getPoint()} still holds the old value afterwards.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void changePoint(User user, int amount) {
        if (userRepository.addPoint(user.getUserId(), amount) == 0) {
            throw new BadRequestExceptionMapper(ErrorMessage.SURVEY_CREATE_POINT_NOT_ENOUGH);
        }
        pointHistoryRepository.save(
            PointHistory.builder()
                .user(user)
                .transactionDate(LocalDateTime.now(ZoneId.of("Asia/Seoul")))
                .operandPoint(amount)
                .build()
        );
    }
}
