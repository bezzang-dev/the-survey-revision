package com.thesurvey.api.service.command.AnsweredQuestionCreateCommands;

import com.thesurvey.api.domain.EnumTypeEntity.CertificationType;
import com.thesurvey.api.domain.Survey;
import com.thesurvey.api.domain.User;
import com.thesurvey.api.service.ParticipationService;
import com.thesurvey.api.service.command.Command;
import lombok.RequiredArgsConstructor;

import java.util.List;

@RequiredArgsConstructor
public class SaveParticipationCommand implements Command {

    private final ParticipationService participationService;
    private final User user;
    private final Survey survey;

    @Override
    public void execute() {
        List<CertificationType> certificationTypes = survey.getCertificationTypes().isEmpty()
                ? List.of(CertificationType.NONE) : List.copyOf(survey.getCertificationTypes());
        participationService.createParticipation(user, certificationTypes, survey);
    }
}
