package com.thesurvey.api.exception.mapper;

import com.thesurvey.api.exception.ErrorMessage;

public class ConflictExceptionMapper extends RuntimeException {

    public ConflictExceptionMapper(ErrorMessage errorMessage) {
        super(errorMessage.getMessage());
    }
}
