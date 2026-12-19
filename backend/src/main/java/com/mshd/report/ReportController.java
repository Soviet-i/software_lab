package com.mshd.report;

import static com.mshd.web.ApiException.invalid;

import com.mshd.coding.CodeParser;
import com.mshd.web.ApiTime;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartHttpServletRequest;

@RestController
class ReportController {
    private final ReportService service;

    ReportController(ReportService service) {
        this.service = service;
    }

    @PostMapping(path = "/disaster-data", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    ReportService.Receipt report(MultipartHttpServletRequest request) {
        request.getParameterMap().forEach((key, values) -> {
            if (values.length != 1) throw invalid(key, "参数重复");
        });
        String code = request.getParameter("code");
        String content = request.getParameter("content");
        Upload upload = null;
        var files = request.getMultiFileMap();
        if (!files.isEmpty()) {
            if (files.size() != 1 || files.get("file") == null || files.get("file").size() != 1 || content != null) {
                throw invalid("file", "仅允许提交一个 file，不能同时提交文字");
            }
            upload = Upload.read(files.getFirst("file"), code);
            code = upload.code();
        }
        var parsed = CodeParser.parse(code);
        if ("0".equals(parsed.carrier())) {
            if (content == null || content.isBlank()) throw invalid("content", "文字内容不能为空");
        } else if (upload == null) {
            throw invalid("file", "非文字载体需要文件");
        }
        return service.save(parsed, content, upload, ApiTime.parse("collectedAt", request.getParameter("collectedAt")));
    }
}
