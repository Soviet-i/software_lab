package com.mshd.web;

import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String field;

    public ApiException(HttpStatus status, String field, String message) {
        super(message);
        this.status = status;
        this.field = field;
    }

    public static ApiException invalid(String field, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, field, message);
    }

    public static ApiException missing(String field) {
        return new ApiException(HttpStatus.NOT_FOUND, field, "未找到有效记录");
    }

    public HttpStatus status() { return status; }
    public String field() { return field; }
}
