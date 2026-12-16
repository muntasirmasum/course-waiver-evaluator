import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";

// Configure pdf.js worker using Vite bundled asset URL (works 100% offline in Tauri and Web)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedDocument {
  text: string;
  fileName: string;
  fileType: "pdf" | "docx" | "txt";
  pageCount?: number;
  charCount: number;
  warning?: string;
}

/**
 * Clean extracted syllabus text while preserving line structure for section parsing.
 */
export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Validate whether extracted text is usable (not empty or scanned image PDF with no OCR).
 */
export function isUsableText(text: string | null | undefined, minChars = 50): boolean {
  if (!text) return false;
  const cleaned = text.replace(/\s+/g, " ").trim();
  return cleaned.length >= minChars;
}

/**
 * Extract text from a PDF File using pdf.js (100% local, no native binary needed).
 */
async function extractPdfFile(file: File): Promise<ExtractedDocument> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const pages: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    // Group items by approximate vertical position to preserve syllabus line breaks
    let lastY: number | null = null;
    const lines: string[] = [];
    let currentLine = "";

    for (const item of textContent.items) {
      if (!("str" in item)) continue;
      const str = item.str;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        currentLine += (currentLine && !currentLine.endsWith(" ") && !str.startsWith(" ") ? " " : "") + str;
      }

      if ("hasEOL" in item && item.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = "";
        lastY = null;
      } else {
        lastY = y;
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pages.push(lines.join("\n"));
  }

  const text = cleanExtractedText(pages.join("\n\n"));
  const warning = !isUsableText(text)
    ? "Very little text could be extracted from this PDF. It may be a scanned image — try pasting the syllabus text manually."
    : undefined;

  return {
    text,
    fileName: file.name,
    fileType: "pdf",
    pageCount: pdf.numPages,
    charCount: text.length,
    warning,
  };
}

/**
 * Extract text from a .docx Word document using mammoth.
 */
async function extractDocxFile(file: File): Promise<ExtractedDocument> {
  const buffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  const text = cleanExtractedText(result.value);
  const warning = !isUsableText(text)
    ? "Very little text was found in this Word document."
    : undefined;

  return {
    text,
    fileName: file.name,
    fileType: "docx",
    charCount: text.length,
    warning,
  };
}

/**
 * Extract text from a plain text or markdown syllabus file.
 */
async function extractTextFile(file: File): Promise<ExtractedDocument> {
  const raw = await file.text();
  const text = cleanExtractedText(raw);
  return {
    text,
    fileName: file.name,
    fileType: "txt",
    charCount: text.length,
    warning: !isUsableText(text) ? "This file contains very little text." : undefined,
  };
}

/**
 * Dispatch extraction by file extension / MIME type.
 */
export async function extractSyllabusFile(file: File): Promise<ExtractedDocument> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf") || file.type === "application/pdf") {
    return extractPdfFile(file);
  }
  if (
    lower.endsWith(".docx") ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return extractDocxFile(file);
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md") || file.type.startsWith("text/")) {
    return extractTextFile(file);
  }
  throw new Error(
    `Unsupported file format (${file.name}). Please upload a PDF, DOCX, or TXT file.`
  );
}
