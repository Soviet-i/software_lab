package com.mshd.security;

import static org.springframework.http.HttpMethod.GET;
import static org.springframework.http.HttpMethod.POST;
import static org.springframework.http.HttpMethod.PUT;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
class SecurityConfig {
    private final ObjectMapper json;

    SecurityConfig(ObjectMapper json) { this.json = json; }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    @Bean
    SecurityFilterChain api(HttpSecurity http, Accounts accounts) throws Exception {
        return http.requestCache(cache -> cache.disable())
                .addFilterAfter(new SessionCheck(accounts), SecurityContextHolderFilter.class)
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(GET, "/health", "/actuator/health", "/csrf").permitAll()
                        .requestMatchers(GET, "/dictionaries/*").authenticated()
                        .requestMatchers(PUT, "/dictionaries/*/*").hasRole("CODER")
                        .requestMatchers(POST, "/disaster-data").hasRole("REPORTER")
                        .requestMatchers(GET, "/disaster-data", "/disaster-data/**")
                            .hasAnyRole("ANALYST", "DECISION", "READER")
                        .requestMatchers(GET, "/statistics").hasAnyRole("ANALYST", "DECISION")
                        .requestMatchers("/users", "/users/**", "/retention/**").hasRole("ADMIN")
                        .anyRequest().denyAll())
                .formLogin(form -> form.loginProcessingUrl("/login")
                        .successHandler((req, res, auth) -> respond(res, 200, Map.of("username", auth.getName(),
                                "role", auth.getAuthorities().iterator().next().getAuthority().substring(5))))
                        .failureHandler((req, res, ex) -> error(res, 401, "账号或密码错误")))
                .logout(logout -> logout.logoutSuccessHandler((req, res, auth) -> res.setStatus(204)))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((req, res, ex) -> error(res, 401, "请先登录"))
                        .accessDeniedHandler((req, res, ex) -> error(res, 403, "权限不足或防伪令牌无效")))
                .build();
    }

    private void error(HttpServletResponse response, int status, String message) throws IOException {
        respond(response, status, Map.of("field", "auth", "message", message));
    }

    private void respond(HttpServletResponse response, int status, Object body) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        json.writeValue(response.getOutputStream(), body);
    }

    private class SessionCheck extends OncePerRequestFilter {
        private final Accounts accounts;

        SessionCheck(Accounts accounts) { this.accounts = accounts; }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            var auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof Accounts.Principal user && !accounts.current(user)) {
                var session = request.getSession(false);
                if (session != null) session.invalidate();
                SecurityContextHolder.clearContext();
                error(response, 401, "账户权限已变更，请重新登录");
                return;
            }
            chain.doFilter(request, response);
        }
    }
}
