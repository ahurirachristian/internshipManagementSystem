package com.example.demo.placement;

import java.time.LocalDateTime;

/** Safe document metadata; never includes the storage UUID/path. */
public record ApplicationDocumentItem(Long id, String documentLabel, String originalFileName,
        String contentType, Long fileSize, LocalDateTime uploadedAt) {
    public static ApplicationDocumentItem from(ApplicationDocument row) {
        return new ApplicationDocumentItem(row.getId(), row.getDocumentLabel(), row.getOriginalFileName(),
                row.getContentType(), row.getFileSize(), row.getUploadedAt());
    }
}
