package com.mshd.web;

import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;

@RestControllerAdvice
class ApiErrors {
    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

    @ExceptionHandler(Exception.class)
    ResponseEntity<?> handle(Exception ex) {
        if (ex instanceof ApiException e) {
            return ResponseEntity.status(e.status()).body(Map.of("field", e.field(), "message", e.getMessage()));
        }
        if (ex instanceof MaxUploadSizeExceededException) {
            return ResponseEntity.status(413).body(Map.of("field", "file", "message", "单文件上限 10 MiB，请求上限 11 MiB"));
        }
        if (ex instanceof MethodArgumentTypeMismatchException e) {
            return ResponseEntity.badRequest().body(Map.of("field", e.getName(), "message", "参数类型错误"));
        }
        if (ex instanceof ErrorResponse error && error.getStatusCode().is4xxClientError()) {
            return ResponseEntity.status(error.getStatusCode()).body(Map.of("field", "request", "message", "请求路径、方法或参数错误"));
        }
        if (ex instanceof MultipartException || ex instanceof org.springframework.http.converter.HttpMessageNotReadableException) {
            return ResponseEntity.badRequest().body(Map.of("field", "request", "message", "请求内容无法解析"));
        }
        log.error("处理请求失败", ex);
        return ResponseEntity.internalServerError().body(Map.of("field", "server", "message", "服务暂时不可用"));
    }
}
