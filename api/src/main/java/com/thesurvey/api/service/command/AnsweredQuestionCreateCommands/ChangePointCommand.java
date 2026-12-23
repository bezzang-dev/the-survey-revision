package com.thesurvey.api.service.command.AnsweredQuestionCreateCommands;

import com.thesurvey.api.domain.User;
import com.thesurvey.api.service.PointService;
import com.thesurvey.api.service.command.Command;
import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
public class ChangePointCommand implements Command {

    private final PointService pointService;
    private final User user;
    private final int rewardPoints;

    @Override
    public void execute() {
        pointService.changePoint(user, rewardPoints);
    }
}
