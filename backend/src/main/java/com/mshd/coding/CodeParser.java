package com.mshd.coding;

import static com.mshd.web.ApiException.invalid;

import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.Set;

public final class CodeParser {
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("uuuuMMddHHmmss")
            .withResolverStyle(ResolverStyle.STRICT);

    private CodeParser() {}

    public record Code(String value, String event, String region, LocalDateTime occurredAt, String source,
                       String carrier, String category, String subtype, String indicator) {}

    public static Code parse(String value) {
        if (value == null || !value.matches("[0-9]{36}")) {
            throw invalid("code", "统一编码必须为 36 位半角数字");
        }
        String event = value.substring(0, 26);
        return new Code(value, event, event.substring(0, 12), eventTime(event),
                value.substring(26, 29), value.substring(29, 30), value.substring(30, 31),
                value.substring(31, 33), value.substring(33));
    }

    public static LocalDateTime eventTime(String event) {
        if (!event.matches("[0-9]{26}")) {
            throw invalid("eventCode", "震情码必须为 26 位数字");
        }
        try {
            LocalDateTime time = LocalDateTime.parse(event.substring(12), TIME);
            if (time.getYear() < 1000) throw invalid("occurredAt", "年份不能小于 1000");
            return time;
        } catch (DateTimeException ex) {
            throw invalid("occurredAt", "震情码中的发震时间无效");
        }
    }

    public static void validateRegion(String prefix) {
        if (!Set.of(2, 4, 6, 9, 12).contains(prefix.length()) || !prefix.matches("[0-9]+")) {
            throw invalid("region", "行政区前缀必须为 2、4、6、9 或 12 位数字");
        }
    }
}
