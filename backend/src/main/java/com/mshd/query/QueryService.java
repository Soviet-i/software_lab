package com.mshd.query;

import static com.mshd.web.ApiException.invalid;
import static com.mshd.web.ApiException.missing;
import static com.mshd.web.ApiTime.format;

import com.mshd.coding.CodeParser;
import com.mshd.query.ReportFilter.Criteria;
import com.mshd.retention.RetentionService;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class QueryService {
    public record Label(String code, String name) {}
    public record Attachment(String url, String name, String mediaType, int bytes) {}
    public record Report(String code, String eventCode, Label region, OffsetDateTime occurredAt,
                         Label source, Label carrier, Label category, Label subtype, Label indicator,
                         OffsetDateTime collectedAt, OffsetDateTime receivedAt, OffsetDateTime expiresAt,
                         String content, Attachment file) {}
    public record Page(long total, List<Report> items) {}
    public record Group(String code, String name, long count) {}
    public record Statistics(long total, List<Group> categories, List<Group> sources, List<Group> carriers) {}
    public record Download(String name, String type, byte[] data) {}

    private final JdbcTemplate db;
    private final RetentionService retention;

    public QueryService(JdbcTemplate db, RetentionService retention) {
        this.db = db;
        this.retention = retention;
    }

    // Limit the rows first; never load the BLOB in a list or detail query.
    private static final String DECODE = """
            SELECT d.*, e.region_code, e.occurred_at, s.name AS source_name, c.name AS carrier_name,
                   k.name AS category_name, t.name AS subtype_name, i.name AS indicator_name,
                   a.extension, a.media_type, a.byte_count,
                   (SELECT r.name FROM region r
                    WHERE r.enabled AND r.code IN (LEFT(e.region_code, 2), LEFT(e.region_code, 4), LEFT(e.region_code, 6),
                                     LEFT(e.region_code, 9), e.region_code)
                    ORDER BY LENGTH(r.code) DESC LIMIT 1) AS region_name
            FROM (%s) d
            JOIN quake_event e ON e.code = d.event_code
            JOIN source s ON s.code = d.source_code
            JOIN carrier c ON c.code = d.carrier_code
            JOIN disaster_class k ON k.code = d.class_code
            JOIN disaster_subtype t ON t.class_code = d.class_code AND t.code = d.subtype_code
            JOIN indicator i ON i.class_code = d.class_code AND i.code = d.indicator_code
            LEFT JOIN attachment a ON a.code = d.code
            ORDER BY d.received_at DESC, d.code DESC
            """;

    public Page list(ReportFilter filter, int page, int size) {
        if (page < 1) throw invalid("page", "页码从 1 开始");
        if (size < 1 || size > 100) throw invalid("size", "每页 1 至 100 条");
        var criteria = filter.criteria(retention.now());
        long total = db.queryForObject(criteria.select("COUNT(*)"), Long.class, criteria.args());
        long offset = (long) (page - 1) * size;
        if (offset >= total) return new Page(total, List.of());
        String rows = criteria.select("*") + " ORDER BY received_at DESC, code DESC LIMIT ? OFFSET ?";
        return new Page(total, db.query(DECODE.formatted(rows), this::report, criteria.args(size, offset)));
    }

    private Criteria exact(String code) {
        CodeParser.parse(code);
        var criteria = new Criteria(retention.now());
        criteria.add("code = ?", code);
        return criteria;
    }

    public Report detail(String code) {
        var criteria = exact(code);
        return db.query(DECODE.formatted(criteria.select("*")), this::report, criteria.args())
                .stream().findFirst().orElseThrow(() -> missing("code"));
    }

    public Download file(String code) {
        var criteria = exact(code);
        String sql = "SELECT extension, media_type, data FROM attachment JOIN ("
                + criteria.select("code") + ") d USING (code)";
        return db.query(sql, (rs, n) -> new Download(code + "." + rs.getString(1), rs.getString(2), rs.getBytes(3)),
                criteria.args()).stream().findFirst().orElseThrow(() -> missing("file"));
    }

    public Statistics statistics(ReportFilter filter) {
        var criteria = filter.criteria(retention.now());
        var categories = group(criteria, "class_code", "disaster_class");
        return new Statistics(categories.stream().mapToLong(Group::count).sum(), categories,
                group(criteria, "source_code", "source"), group(criteria, "carrier_code", "carrier"));
    }

    private List<Group> group(Criteria criteria, String column, String table) {
        String counts = criteria.select(column + " AS code, COUNT(*) AS cnt") + " GROUP BY " + column;
        String sql = "SELECT g.code, dict.name, g.cnt FROM (" + counts + ") g JOIN "
                + table + " dict ON g.code = dict.code ORDER BY g.code";
        return db.query(sql, (rs, n) -> new Group(rs.getString(1), rs.getString(2), rs.getLong(3)), criteria.args());
    }

    private Report report(ResultSet rs, int row) throws SQLException {
        String code = rs.getString("code");
        String extension = rs.getString("extension");
        Attachment file = extension == null ? null : new Attachment("/api/disaster-data/" + code + "/file",
                code + "." + extension, rs.getString("media_type"), rs.getInt("byte_count"));
        String region = rs.getString("region_code");
        String place = rs.getString("region_name");
        String category = rs.getString("class_code");
        return new Report(code, rs.getString("event_code"), new Label(region, place == null ? region : place),
                format(rs.getObject("occurred_at", LocalDateTime.class)),
                new Label(rs.getString("source_code"), rs.getString("source_name")),
                new Label(rs.getString("carrier_code"), rs.getString("carrier_name")),
                new Label(category, rs.getString("category_name")),
                new Label(category + rs.getString("subtype_code"), rs.getString("subtype_name")),
                new Label(category + rs.getString("indicator_code"), rs.getString("indicator_name")),
                format(rs.getObject("collected_at", LocalDateTime.class)),
                format(rs.getObject("received_at", LocalDateTime.class)),
                format(rs.getObject("expires_at", LocalDateTime.class)), rs.getString("content"), file);
    }
}
