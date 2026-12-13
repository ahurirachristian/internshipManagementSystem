package com.example.demo.placement;

import org.springframework.core.io.Resource;

public record ApplicationDocumentDownload(String originalFileName, String contentType, Resource resource) { }
