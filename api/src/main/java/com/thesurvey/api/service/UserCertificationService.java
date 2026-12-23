package com.thesurvey.api.service;

import com.thesurvey.api.domain.EnumTypeEntity.CertificationType;
import com.thesurvey.api.dto.request.user.UserCertificationUpdateRequestDto;
import com.thesurvey.api.dto.response.userCertification.UserCertificationListDto;
import com.thesurvey.api.exception.ErrorMessage;
import com.thesurvey.api.exception.mapper.ForbiddenRequestExceptionMapper;
import com.thesurvey.api.repository.UserCertificationRepository;
import com.thesurvey.api.service.mapper.UserCertificationMapper;
import com.thesurvey.api.util.UserUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserCertificationService {

    private final UserCertificationRepository userCertificationRepository;
    private final UserCertificationMapper userCertificationMapper;
    private final UserUtil userUtil;

    @Transactional(readOnly = true)
    public UserCertificationListDto getUserCertifications() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        Long userId = userUtil.getUserIdFromAuthentication(authentication);
        log.info("Fetching certifications for user ID: {}", userId);
        return userCertificationMapper.toUserCertificationListDto(userId);
    }

    /**
     * Nothing here proves who the user is, so no new certification is given until a real provider is connected.
     * Certifications the user already has may be sent back unchanged.
     */
    @Transactional(readOnly = true)
    public UserCertificationListDto updateUserCertification(Authentication authentication,
                                                            UserCertificationUpdateRequestDto userCertificationUpdateRequestDto) {
        Long userId = userUtil.getUserIdFromAuthentication(authentication);
        Set<CertificationType> requested = getRequestedCertifications(userCertificationUpdateRequestDto);
        requested.removeAll(userCertificationRepository.findUserCertificationTypeByUserId(userId));
        if (!requested.isEmpty()) {
            log.warn("Rejected unverified certifications {} for user ID: {}", requested, userId);
            throw new ForbiddenRequestExceptionMapper(ErrorMessage.CERTIFICATION_NOT_AVAILABLE);
        }
        return userCertificationMapper.toUserCertificationListDto(userId);
    }

    /**
     * This method is a scheduled task that runs every day at midnight
     * (in the "Asia/Seoul" timezone) to delete expired user certifications from the database.
     */
    @Transactional
    @Scheduled(cron = "0 0 0 * * ?", zone = "Asia/Seoul")
    public void deleteExpiredCertificates() {
        log.info("Deleting expired certifications");
        userCertificationRepository.deleteByExpirationDateLessThanEqual(
                LocalDateTime.now(ZoneId.of("Asia/Seoul")));
        log.info("Expired certifications deleted");
    }

    private Set<CertificationType> getRequestedCertifications(UserCertificationUpdateRequestDto request) {
        Set<CertificationType> requested = EnumSet.noneOf(CertificationType.class);
        if (request.getIsKakaoCertificated()) {
            requested.add(CertificationType.KAKAO);
        }
        if (request.getIsNaverCertificated()) {
            requested.add(CertificationType.NAVER);
        }
        if (request.getIsGoogleCertificated()) {
            requested.add(CertificationType.GOOGLE);
        }
        if (request.getIsWebMailCertificated()) {
            requested.add(CertificationType.WEBMAIL);
        }
        if (request.getIsDriverLicenseCertificated()) {
            requested.add(CertificationType.DRIVER_LICENSE);
        }
        if (request.getIsIdentityCardCertificated()) {
            requested.add(CertificationType.IDENTITY_CARD);
        }
        return requested;
    }
}
