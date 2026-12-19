package com.mshd.coding;

import com.mshd.web.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CodeParserTest {
    @Test
    void r1CourseCode() {
        var code = CodeParser.parse("632626200206202105220204001010302001");
        assertThat(code.region()).isEqualTo("632626200206");
        assertThat(code.occurredAt()).isEqualTo("2021-05-22T02:04:00");
        assertThat(code.source()).isEqualTo("101");
        assertThat(code.carrier()).isEqualTo("0");
        assertThat(code.category()).isEqualTo("3");
        assertThat(code.subtype()).isEqualTo("02");
        assertThat(code.indicator()).isEqualTo("001");
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "63262620020620210522020400101030200", "6326262002062021052202040010103020010",
        "632626200206202102290204001010302001", "632626200206202105222400001010302001",
        "63262620020620210522020400101030200１"
    })
    void r4InvalidCode(String input) {
        assertThatThrownBy(() -> CodeParser.parse(input)).isInstanceOf(ApiException.class);
    }
}
