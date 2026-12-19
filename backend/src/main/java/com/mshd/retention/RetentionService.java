package com.mshd.retention;

import static com.mshd.web.ApiException.invalid;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class RetentionService {
    private static final int BATCH = 100;
    private final JdbcTemplate db;
    private final Clock clock;

    public RetentionService(JdbcTemplate db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    public LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    private String key(String carrier) {
        if (!carrier.matches("[0-4]")) throw invalid("carrier", "载体码无效");
        return "retention.days." + carrier;
    }

    public int days(String carrier) {
        return db.queryForObject("SELECT config_value FROM system_config WHERE config_key = ?",
                Integer.class, key(carrier));
    }

    public void configure(String carrier, Integer days) {
        if (days == null || days < 1 || days > 36500) throw invalid("days", "保留天数应为 1 至 36500");
        db.update("UPDATE system_config SET config_value = ? WHERE config_key = ?", days.toString(), key(carrier));
    }

    // No outer transaction: release row locks and commit after each batch.
    @Scheduled(fixedDelayString = "PT1H", initialDelayString = "PT1H")
    public int cleanup() {
        LocalDateTime cutoff = now();
        int deleted = 0;
        int count;
        do {
            count = db.update("DELETE FROM disaster_data WHERE expires_at <= ? ORDER BY expires_at, code LIMIT ?",
                    cutoff, BATCH);
            deleted += count;
        } while (count == BATCH);
        return deleted;
    }
}
