package com.mshd.query;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class QueryController {
    private final QueryService service;

    QueryController(QueryService service) { this.service = service; }

    @GetMapping("/disaster-data")
    QueryService.Page list(ReportFilter filter, @RequestParam(defaultValue = "1") int page,
                           @RequestParam(defaultValue = "20") int size) {
        return service.list(filter, page, size);
    }

    @GetMapping("/disaster-data/{code}")
    QueryService.Report detail(@PathVariable String code) {
        return service.detail(code);
    }

    @GetMapping("/disaster-data/{code}/file")
    ResponseEntity<byte[]> file(@PathVariable String code) {
        var file = service.file(code);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(file.name()).build().toString())
                .contentType(MediaType.parseMediaType(file.type())).body(file.data());
    }

    @GetMapping("/statistics")
    QueryService.Statistics statistics(ReportFilter filter) { return service.statistics(filter); }
}
