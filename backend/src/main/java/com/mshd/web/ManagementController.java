package com.mshd.web;

import com.mshd.coding.DictionaryService;
import com.mshd.retention.RetentionService;
import com.mshd.security.Accounts;
import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ManagementController {
    record RoleChange(Accounts.Role role) {}
    record Policy(Integer days) {}

    private final Accounts accounts;
    private final DictionaryService dictionaries;
    private final RetentionService retention;

    ManagementController(Accounts accounts, DictionaryService dictionaries, RetentionService retention) {
        this.accounts = accounts;
        this.dictionaries = dictionaries;
        this.retention = retention;
    }

    @GetMapping("/csrf")
    CsrfToken csrf(CsrfToken token) { return token; }

    @GetMapping("/users")
    List<Accounts.Account> users() { return accounts.list(); }

    @PutMapping("/users/{id}/role")
    Accounts.Account change(@PathVariable long id, @RequestBody RoleChange change, Principal actor) {
        return accounts.change(id, change.role(), actor.getName());
    }

    @GetMapping("/dictionaries/{kind}")
    List<DictionaryService.Entry> dictionary(@PathVariable String kind, @RequestParam(required = false) String category) {
        return dictionaries.list(kind, category);
    }

    @PutMapping("/dictionaries/{kind}/{key}")
    DictionaryService.Entry save(@PathVariable String kind, @PathVariable String key,
                                 @RequestBody DictionaryService.Change change) {
        return dictionaries.save(kind, key, change);
    }

    @GetMapping("/retention/{carrier}")
    Policy policy(@PathVariable String carrier) { return new Policy(retention.days(carrier)); }

    @PutMapping("/retention/{carrier}")
    Policy configure(@PathVariable String carrier, @RequestBody Policy policy) {
        retention.configure(carrier, policy.days());
        return policy;
    }

    @PostMapping("/retention/cleanup")
    Map<String, Integer> cleanup() { return Map.of("deleted", retention.cleanup()); }
}
