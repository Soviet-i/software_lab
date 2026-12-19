package com.mshd.web;

import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

public final class ApiTime {
    private static final ZoneOffset OFFSET = ZoneOffset.ofHours(8);

    private ApiTime() {}

    public static LocalDateTime parse(String field, String input) {
        if (input == null) return null;
        try {
            OffsetDateTime value = OffsetDateTime.parse(input);
            if (OFFSET.equals(value.getOffset()) && value.getYear() >= 1000 && value.getYear() <= 9999
                    && value.getNano() == 0) return value.toLocalDateTime();
        } catch (DateTimeException ignored) {
            // Report all invalid date/time parts against the original field.
        }
        throw ApiException.invalid(field, "请使用带 +08:00 的 ISO 8601 时间，精确到秒");
    }

    public static OffsetDateTime format(LocalDateTime value) {
        return value == null ? null : value.atOffset(OFFSET);
    }
}
