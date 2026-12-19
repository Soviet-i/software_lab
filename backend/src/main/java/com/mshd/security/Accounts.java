package com.mshd.security;

import static com.mshd.web.ApiException.invalid;

import com.mshd.web.ApiException;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class Accounts implements ApplicationRunner, UserDetailsService {
    public enum Role { REPORTER, ANALYST, DECISION, READER, CODER, ADMIN }
    public record Account(long id, String username, Role role, boolean enabled) {}

    static class Principal extends User {
        final long version;
        Principal(String name, String hash, String role, boolean enabled, long version) {
            super(name, hash, enabled, true, true, true, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
            this.version = version;
        }
    }

    private final JdbcTemplate db;
    private final PasswordEncoder encoder;
    private final Environment env;

    public Accounts(JdbcTemplate db, PasswordEncoder encoder, Environment env) {
        this.db = db;
        this.encoder = encoder;
        this.env = env;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (db.queryForObject("SELECT COUNT(*) FROM app_user", Integer.class) != 0) return;
        Set<String> used = new HashSet<>();
        for (Role role : Role.values()) {
            String key = "MSHD_PASSWORD_" + role;
            String password = env.getProperty(key, "");
            if (!password.matches("[!-~]{12,64}") || !used.add(password)) {
                throw new IllegalStateException("首次启动请配置互不相同的 12–64 位可见 ASCII 密码：" + key);
            }
            db.update("INSERT INTO app_user (username, password_hash, role_name) VALUES (?, ?, ?)",
                    role.name().toLowerCase(Locale.ROOT), encoder.encode(password), role.name());
        }
    }

    @Override
    public Principal loadUserByUsername(String username) {
        return db.query("SELECT * FROM app_user WHERE username = ?", (rs, row) ->
                new Principal(rs.getString("username"), rs.getString("password_hash"), rs.getString("role_name"),
                        rs.getBoolean("enabled"), rs.getLong("role_version")), username).stream().findFirst()
                .orElseThrow(() -> new UsernameNotFoundException("账户不存在"));
    }

    boolean current(Principal user) {
        return db.queryForObject("SELECT EXISTS(SELECT 1 FROM app_user WHERE username = ? AND enabled AND role_version = ?)",
                Boolean.class, user.getUsername(), user.version);
    }

    public List<Account> list() {
        return db.query("SELECT id, username, role_name, enabled FROM app_user ORDER BY id",
                (rs, n) -> new Account(rs.getLong(1), rs.getString(2), Role.valueOf(rs.getString(3)), rs.getBoolean(4)));
    }

    @Transactional
    public Account change(long id, Role role, String operator) {
        if (role == null) throw invalid("role", "请指定角色");
        if (db.update("""
                UPDATE app_user SET role_name = ?, role_version = role_version + 1
                WHERE id = ? AND username <> ?
                """, role.name(), id, operator) == 0) {
            if (list().stream().anyMatch(u -> u.id() == id)) throw invalid("id", "管理员不能更改自己的角色");
            throw ApiException.missing("id");
        }
        return list().stream().filter(u -> u.id() == id).findFirst().orElseThrow();
    }
}
