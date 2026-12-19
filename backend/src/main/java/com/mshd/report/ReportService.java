package com.mshd.report;

import com.mshd.coding.CodeParser.Code;
import com.mshd.coding.DictionaryService;
import com.mshd.retention.RetentionService;
import com.mshd.web.ApiException;
import com.mshd.web.ApiTime;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {
    public record Receipt(String code, OffsetDateTime receivedAt, OffsetDateTime expiresAt) {}

    private final JdbcTemplate db;
    private final DictionaryService dictionaries;
    private final RetentionService retention;

    public ReportService(JdbcTemplate db, DictionaryService dictionaries, RetentionService retention) {
        this.db = db;
        this.dictionaries = dictionaries;
        this.retention = retention;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Receipt save(Code code, String content, Upload upload, LocalDateTime collectedAt) {
        dictionaries.validate(code);
        // The event upsert serializes concurrent writes to the same event, even on first submission.
        db.update("""
                INSERT INTO quake_event (code, region_code, occurred_at) VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE code = quake_event.code
                """, code.event(), code.region(), code.occurredAt());
        var existing = db.queryForList("SELECT expires_at FROM disaster_data WHERE code = ? FOR UPDATE",
                LocalDateTime.class, code.value());
        var received = retention.now();
        if (!existing.isEmpty()) {
            if (existing.get(0).isAfter(received)) {
                throw new ApiException(HttpStatus.CONFLICT, "code", "同码灾情仍在有效期内");
            }
            db.update("DELETE FROM disaster_data WHERE code = ? AND expires_at <= ?", code.value(), received);
        }
        var expires = received.plusDays(retention.days(code.carrier()));
        db.update("""
                INSERT INTO disaster_data
                  (code, event_code, source_code, carrier_code, class_code, subtype_code, indicator_code,
                   content, collected_at, received_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, code.value(), code.event(), code.source(), code.carrier(), code.category(),
                code.subtype(), code.indicator(), content, collectedAt, received, expires);
        if (upload != null) {
            db.update("INSERT INTO attachment (code, extension, media_type, data) VALUES (?, ?, ?, ?)",
                    code.value(), upload.extension(), upload.mediaType(), upload.data());
        }
        return new Receipt(code.value(), ApiTime.format(received), ApiTime.format(expires));
    }
}
