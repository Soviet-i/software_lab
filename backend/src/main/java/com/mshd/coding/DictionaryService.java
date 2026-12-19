package com.mshd.coding;

import static com.mshd.web.ApiException.invalid;

import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DictionaryService {
    public record Entry(String code, String name, boolean enabled) {}
    public record Change(String name, Boolean enabled) {}

    // SQL identifiers only come from this closed set. Child codes include their parent on the wire.
    private enum Kind {
        REGION("region", 0), SOURCE("source", 3), CARRIER("carrier", 1),
        CLASS("disaster_class", 1), SUBTYPE("disaster_subtype", 3), INDICATOR("indicator", 4);

        final String table;
        final int length;
        Kind(String table, int length) {
            this.table = table;
            this.length = length;
        }

        static Kind of(String key) {
            for (Kind kind : values()) {
                if (kind.name().equalsIgnoreCase(key)) return kind;
            }
            throw invalid("kind", "未知字典类型");
        }

        boolean child() { return this == SUBTYPE || this == INDICATOR; }
    }

    private final JdbcTemplate db;
    public DictionaryService(JdbcTemplate db) { this.db = db; }

    public List<Entry> list(String kind, String category) {
        Kind type = Kind.of(kind);
        String key = type.child() ? "CONCAT(class_code, code)" : "code";
        String sql = "SELECT " + key + ", name, enabled FROM " + type.table;
        if (category != null && (!type.child() || !category.matches("[0-9]"))) {
            throw invalid("category", "只有子类和指标可以按一位灾害大类筛选");
        }
        return db.query(sql + (category == null ? "" : " WHERE class_code = ?") + " ORDER BY 1",
                (rs, n) -> new Entry(rs.getString(1), rs.getString(2), rs.getBoolean(3)),
                category == null ? new Object[0] : new Object[]{category});
    }

    @Transactional
    public Entry save(String kind, String key, Change change) {
        Kind type = Kind.of(kind);
        if (change.name() == null || change.name().isBlank() || change.name().length() > 128) {
            throw invalid("name", "名称长度应为 1 至 128 个字符");
        }
        if (change.enabled() == null) throw invalid("enabled", "需要指定是否启用");
        if (type == Kind.REGION) CodeParser.validateRegion(key);
        else if (!key.matches("[0-9]{" + type.length + "}")) throw invalid("key", "字典编码格式错误");

        String name = change.name().strip();
        if (type == Kind.INDICATOR) {
            requireEnabled(Kind.CLASS, key.substring(0, 1));
            db.update("""
                    INSERT INTO indicator (class_code, code, name, enabled) VALUES (?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE name = ?, enabled = ?
                    """, key.substring(0, 1), key.substring(1), name, change.enabled(), name, change.enabled());
        } else if (type == Kind.REGION || type == Kind.SOURCE) {
            db.update("INSERT INTO " + type.table + " (code, name, enabled) VALUES (?, ?, ?) "
                    + "ON DUPLICATE KEY UPDATE name = ?, enabled = ?", key, name, change.enabled(), name, change.enabled());
        } else {
            throw invalid("kind", "只可维护地区、来源和指标");
        }
        return new Entry(key, name, change.enabled());
    }

    public void validate(CodeParser.Code code) {
        requireEnabled(Kind.SOURCE, code.source());
        requireEnabled(Kind.CARRIER, code.carrier());
        requireEnabled(Kind.CLASS, code.category());
        requireEnabled(Kind.SUBTYPE, code.category(), code.subtype());
        requireEnabled(Kind.INDICATOR, code.category(), code.indicator());
    }

    private void requireEnabled(Kind type, String... key) {
        String sql = "SELECT enabled FROM " + type.table
                + (type.child() ? " WHERE class_code = ? AND code = ?" : " WHERE code = ?") + " FOR SHARE";
        if (!db.queryForList(sql, Boolean.class, (Object[]) key).contains(true)) {
            throw invalid(type.name().toLowerCase(java.util.Locale.ROOT), "编码不存在或已停用：" + String.join("", key));
        }
    }
}
