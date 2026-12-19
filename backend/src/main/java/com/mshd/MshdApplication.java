package com.mshd;

import java.time.Clock;
import java.time.ZoneOffset;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class MshdApplication {

    @Bean
    Clock clock() {
        return Clock.system(ZoneOffset.ofHours(8));
    }

    public static void main(String[] args) {
        SpringApplication.run(MshdApplication.class, args);
    }
}
