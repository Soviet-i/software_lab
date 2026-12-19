package com.mshd.report;

import static com.mshd.web.ApiException.invalid;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.tika.Tika;
import org.springframework.web.multipart.MultipartFile;

record Upload(String code, String extension, String mediaType, byte[] data) {
    private static final Pattern NAME = Pattern.compile("([0-9]{36})[.]([a-zA-Z0-9]+)");
    private static final Tika DETECTOR = new Tika();
    private record Format(char carrier, String mime) {}
    private static final Map<String, Format> FORMATS = Map.of(
            "png", new Format('1', "image/png"), "jpg", new Format('1', "image/jpeg"),
            "jpeg", new Format('1', "image/jpeg"), "mp3", new Format('2', "audio/mpeg"),
            "mp4", new Format('3', "video/mp4"), "pdf", new Format('4', "application/pdf"));

    static Upload read(MultipartFile file, String suppliedCode) {
        String name = file.getOriginalFilename();
        Matcher matcher = NAME.matcher(name == null ? "" : name);
        if (!matcher.matches() || file.isEmpty()) throw invalid("file", "需要以统一编码命名的非空文件");
        String code = matcher.group(1);
        if (suppliedCode != null && !code.equals(suppliedCode)) throw invalid("code", "编码与文件名不一致");
        String extension = matcher.group(2).toLowerCase(Locale.ROOT);
        Format format = FORMATS.get(extension);
        if (format == null || format.carrier() != code.charAt(29)) throw invalid("file", "扩展名与载体不匹配");
        try {
            byte[] data = file.getBytes();
            String detected = DETECTOR.detect(data);
            if (!format.mime().equals(detected) && !isMp4(extension, detected, data)) {
                throw invalid("file", "文件内容与扩展名不匹配");
            }
            return new Upload(code, extension, format.mime(), data);
        } catch (IOException ex) {
            throw invalid("file", "无法读取文件");
        }
    }

    // Tika Core also reports ISO base media files as QuickTime. Check the ftyp box, not the filename.
    private static boolean isMp4(String extension, String detected, byte[] data) {
        if (!extension.equals("mp4") || data.length < 16
                || !(detected.equals("video/quicktime") || detected.equals("application/mp4"))) return false;
        int size = ByteBuffer.wrap(data).getInt();
        if (size < 16 || size > data.length || size % 4 != 0) return false;
        String type = new String(data, 4, 8, StandardCharsets.US_ASCII);
        return type.matches("ftyp(isom|iso[2-9]|mp4[12]|avc1|M4V )");
    }
}
