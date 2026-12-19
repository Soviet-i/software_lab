package com.mshd.query;

import static com.mshd.web.ApiException.invalid;

import com.mshd.coding.CodeParser;
import com.mshd.web.ApiTime;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

public record ReportFilter(String eventCode, String region, String source, String carrier,
                           String category, String from, String to) {
    Criteria criteria(LocalDateTime now) {
        Criteria result = new Criteria(now);
        if (eventCode != null) {
            CodeParser.eventTime(eventCode);
            result.add("event_code = ?", eventCode);
        }
        if (region != null) {
            CodeParser.validateRegion(region);
            result.add("event_code LIKE ?", region + "%");
        }
        if (source != null) {
            if (!source.matches("[0-9]{3}")) throw invalid("source", "来源应为三位数字");
            result.add("source_code = ?", source);
        }
        if (carrier != null) {
            if (!carrier.matches("[0-4]")) throw invalid("carrier", "载体码无效");
            result.add("carrier_code = ?", carrier);
        }
        if (category != null) {
            if (!category.matches("[1-5]")) throw invalid("category", "灾害大类无效");
            result.add("class_code = ?", category);
        }
        var start = ApiTime.parse("from", from);
        var end = ApiTime.parse("to", to);
        if (start != null && end != null && !start.isBefore(end)) throw invalid("to", "结束时间应晚于开始时间");
        if (start != null) result.add("received_at >= ?", start);
        if (end != null) result.add("received_at < ?", end);
        return result;
    }

    static final class Criteria {
        private final List<String> clauses = new ArrayList<>();
        private final List<Object> params = new ArrayList<>();

        Criteria(LocalDateTime now) {
            add("expires_at > ?", now);
        }

        void add(String clause, Object value) {
            clauses.add(clause);
            params.add(value);
        }

        String select(String columns) {
            return "SELECT " + columns + " FROM disaster_data WHERE " + String.join(" AND ", clauses);
        }

        Object[] args(Object... extra) {
            var values = new ArrayList<>(params);
            values.addAll(List.of(extra));
            return values.toArray();
        }
    }
}
