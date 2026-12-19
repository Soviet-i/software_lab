package com.mshd.query;

import com.mshd.retention.RetentionService;
import com.mshd.web.ApiException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Runs against the PNG fixture in the disposable MySQL network of system.test.mjs. */
class ExpirationIT {
    private static final ZoneOffset OFFSET = ZoneOffset.ofHours(8);
    private static final String CODE = "632626200206202105220204001011302001";

    @Test
    void n5AllReadsExpireAtExactlyTheSameSecond() {
        var db = new JdbcTemplate(new DriverManagerDataSource(
                "jdbc:mysql://mysql:3306/mshd_test?serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true",
                "tester", System.getenv("MSHD_TEST_PASSWORD")));
        var expiry = db.queryForObject("SELECT expires_at FROM disaster_data WHERE code = ?",
                LocalDateTime.class, CODE);
        var filter = new ReportFilter(null, null, null, "1", null, null, null);
        var before = queryAt(db, expiry.minusSeconds(1));
        assertThat(before.list(filter, 1, 20).total()).isOne();
        assertThat(before.statistics(filter).total()).isOne();
        assertThat(before.detail(CODE).code()).isEqualTo(CODE);
        assertThat(before.file(CODE).data()).isNotEmpty();

        var at = queryAt(db, expiry);
        assertThat(at.list(filter, 1, 20).total()).isZero();
        assertThat(at.statistics(filter).total()).isZero();
        assertThatThrownBy(() -> at.detail(CODE)).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.status()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThatThrownBy(() -> at.file(CODE)).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.status()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    private QueryService queryAt(JdbcTemplate db, LocalDateTime time) {
        var clock = Clock.fixed(time.toInstant(OFFSET), OFFSET);
        return new QueryService(db, new RetentionService(db, clock));
    }
}
