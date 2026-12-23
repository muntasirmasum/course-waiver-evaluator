import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  FilePlus2,
  FileText,
  Layers,
  Upload,
  X,
} from "lucide-react";
import type { StudentSyllabusFile } from "../types";
import { extractSyllabusFile, isUsableText } from "../lib/extractors";

interface MultiSyllabusDropzoneProps {
  label: string;
  subtitle?: string;
  files: StudentSyllabusFile[];
  pastedText: string;
  onChangeFiles: (files: StudentSyllabusFile[]) => void;
  onChangePastedText: (text: string) => void;
}

export const MultiSyllabusDropzone: React.FC<MultiSyllabusDropzoneProps> = ({
  label,
  subtitle,
  files,
  pastedText,
  onChangeFiles,
  onChangePastedText,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [mode, setMode] = useState<"upload" | "paste">("upload");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  async function handleIncomingFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setError(null);
    setLoading(true);
    const extracted: StudentSyllabusFile[] = [];
    const errors: string[] = [];

    for (const file of incoming) {
      try {
        const doc = await extractSyllabusFile(file);
        extracted.push({
          id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: doc.fileName,
          text: doc.text,
          pageCount: doc.pageCount,
          warning: doc.warning,
        });
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Failed to extract ${file.name}`
        );
      }
    }

    if (extracted.length > 0) {
      setMode("upload");
      onChangeFiles([...files, ...extracted]);
    }
    if (errors.length > 0) {
      setError(errors.join(" "));
    }
    setLoading(false);
  }

  function handleDragEnter(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setDragging(true);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setDragging(false);
    if (e.dataTransfer?.files?.length) {
      void handleIncomingFiles(e.dataTransfer.files);
    }
  }

  function removeFile(id: string) {
    const next = files.filter((f) => f.id !== id);
    onChangeFiles(next);
    if (previewId === id) setPreviewId(null);
  }

  function clearAll() {
    onChangeFiles([]);
    onChangePastedText("");
    setError(null);
    setPreviewId(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const totalChars =
    mode === "upload"
      ? files.reduce((sum, f) => sum + f.text.length, 0)
      : pastedText.length;

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-xl border bg-white shadow-2xs transition dark:bg-slate-900 ${
        dragging
          ? "border-indigo-500 ring-2 ring-indigo-500/20"
          : "border-slate-200/90 dark:border-slate-800"
      }`}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
            {label}
            {files.length > 1 && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 normal-case dark:bg-indigo-950 dark:text-indigo-300">
                <Layers className="h-2.5 w-2.5" />
                {files.length} combined
              </span>
            )}
          </div>
          {subtitle && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {subtitle}
            </div>
          )}
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
              mode === "upload"
                ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Upload className="h-3 w-3" />
            Files
          </button>
          <button
            type="button"
            onClick={() => setMode("paste")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
              mode === "paste"
                ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <ClipboardPaste className="h-3 w-3" />
            Paste
          </button>
        </div>
      </div>

      <div className="p-3">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleIncomingFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        {mode === "upload" ? (
          files.length === 0 ? (
            <div
              onClick={() => inputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition ${
                dragging
                  ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                  : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-slate-600 dark:hover:bg-slate-800"
              }`}
            >
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-400">
                <Upload className="h-4 w-4" />
              </div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {loading
                  ? "Extracting text..."
                  : dragging
                  ? "Release to drop syllabus file(s)"
                  : "Drop one or multiple syllabi here, or click to browse"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                PDF, Word (.docx), or TXT — combine 2+ prior courses against 1 target course
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {files.map((f) => {
                const usable = isUsableText(f.text);
                const expanded = previewId === f.id;
                return (
                  <div
                    key={f.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            usable
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300"
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {f.fileName}
                          </div>
                          <div className="flex items-center gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                            {usable && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" /> Ready
                              </span>
                            )}
                            {f.pageCount && <span>{f.pageCount} pp.</span>}
                            <span>{f.text.length.toLocaleString()} chars</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewId(expanded ? null : f.id)}
                          title="Preview extracted text"
                          className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          {expanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFile(f.id)}
                          title="Remove this file"
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {f.warning && (
                      <div className="mt-1.5 flex items-start gap-1.5 rounded bg-amber-50 px-2 py-1 text-[10.5px] text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>{f.warning}</span>
                      </div>
                    )}

                    {expanded && (
                      <pre className="mt-2 max-h-36 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                        {f.text.slice(0, 2500)}
                        {f.text.length > 2500 ? "\n\n... (truncated preview)" : ""}
                      </pre>
                    )}
                  </div>
                );
              })}

              {/* Add another syllabus / combined summary row */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100/70 dark:border-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  {loading ? "Adding..." : "+ Add Another Syllabus"}
                </button>
                <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                  {totalChars.toLocaleString()} total chars
                </span>
              </div>
            </div>
          )
        ) : (
          <div>
            <textarea
              value={pastedText}
              onChange={(e) => {
                setError(null);
                onChangePastedText(e.target.value);
              }}
              placeholder="Paste one or more student syllabi here (separate multiple courses with a blank line)..."
              rows={6}
              className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100 focus:outline-none dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{pastedText.length.toLocaleString()} characters</span>
              {pastedText && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-slate-400 hover:text-rose-600"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </div>
  );
};
