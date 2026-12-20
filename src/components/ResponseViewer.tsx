import React, { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import {
  Check,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Download,
  Search,
  XCircle,
} from "lucide-react";
import { HttpResponseOutput, TestResult } from "../types";
import { JsonTreeViewer } from "./JsonTreeViewer";

interface Props {
  response: HttpResponseOutput | null;
  error: string | null;
  loading: boolean;
  testResults?: TestResult[];
  onToast?: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatXmlOrHtml(source: string): string {
  let formatted = "";
  let indent = 0;
  const tokens = source.replace(/>\s*</g, ">\n<").split("\n");
  for (const raw of tokens) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("</")) {
      indent = Math.max(0, indent - 1);
    }
    formatted += `${"  ".repeat(indent)}${line}\n`;
    if (
      line.startsWith("<") &&
      !line.startsWith("</") &&
      !line.startsWith("<!") &&
      !line.startsWith("<?") &&
      !line.endsWith("/>") &&
      !/<\/[^>]+>$/.test(line)
    ) {
      indent += 1;
    }
  }
  return formatted.trim();
}

function highlightMarkup(text: string): React.ReactNode {
  const parts = text.split(/(<\/?[\w:-]+(?:\s+[^>]*)?\/?>)/g);
  return parts.map((part, idx) => {
    if (/^<\/?[\w:-]+/.test(part) && part.endsWith(">")) {
      return (
        <span key={idx} className="json-key">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function highlightJsonLine(text: string): React.ReactNode {
  const regex =
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;
  const result: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = "json-number";
    if (/^"/.test(token)) {
      cls = /:$/.test(token) ? "json-key" : "json-string";
    } else if (/true|false/.test(token)) {
      cls = "json-boolean";
    } else if (/null/.test(token)) {
      cls = "json-null";
    }
    result.push(
      <span key={key++} className={cls}>
        {token}
      </span>
    );
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) {
    result.push(text.slice(lastIndex));
  }
  return result;
}

export const ResponseViewer: React.FC<Props> = ({
  response,
  error,
  loading,
  testResults = [],
  onToast,
}) => {
  const [tab, setTab] = useState<"body" | "headers" | "tests">("body");
  const [viewMode, setViewMode] = useState<"tree" | "pretty" | "raw">("tree");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);
  const [expandSignal, setExpandSignal] = useState<{
    mode: "expand" | "collapse";
    seq: number;
  } | null>(null);

  const isImage = useMemo(
    () =>
      Boolean(
        response?.contentType?.toLowerCase().startsWith("image/") &&
          response?.bodyBase64
      ),
    [response]
  );

  const isMarkup = useMemo(() => {
    if (!response || response.isJson) return false;
    const ct = (response.contentType || "").toLowerCase();
    return ct.includes("html") || ct.includes("xml");
  }, [response]);

  const parsedJson = useMemo(() => {
    if (!response?.isJson) return undefined;
    try {
      return JSON.parse(response.body);
    } catch {
      return undefined;
    }
  }, [response]);

  const formattedBody = useMemo(() => {
    if (!response) return "";
    if (viewMode !== "raw") {
      if (response.isJson && parsedJson !== undefined) {
        return JSON.stringify(parsedJson, null, 2);
      }
      if (isMarkup) {
        return formatXmlOrHtml(response.body);
      }
    }
    return response.body;
  }, [response, parsedJson, viewMode, isMarkup]);

  const matchCount = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !formattedBody) return 0;
    return formattedBody.toLowerCase().split(q).length - 1;
  }, [formattedBody, search]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedBody);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleSaveToFile = async () => {
    if (!response) return;
    try {
      const ext = response.isJson
        ? "json"
        : response.contentType.includes("html")
          ? "html"
          : response.contentType.includes("xml")
            ? "xml"
            : response.contentType.includes("png")
              ? "png"
              : response.contentType.includes("jpeg")
                ? "jpg"
                : "txt";
      const targetPath = await save({
        defaultPath: `response.${ext}`,
      });
      if (!targetPath) return;
      await invoke("save_bytes_to_file", {
        path: targetPath,
        base64Data: response.bodyBase64 ?? null,
        textData: response.bodyBase64 ? null : formattedBody,
      });
      onToast?.("响应已保存到文件");
    } catch (e) {
      onToast?.(`保存失败：${String(e)}`);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 min-h-0 items-center justify-center bg-slate-950/60 text-xs text-slate-400">
        正在发送请求...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-2 bg-slate-950/60 px-6 text-center">
        <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 font-mono text-xs text-rose-300">
          {error}
        </div>
      </div>
    );
  }

  if (!response) {
    return (
      <div className="flex flex-1 min-h-0 items-center justify-center bg-slate-950/60 text-xs text-slate-500">
        点击「发送」或按 Cmd+Enter 查看响应结果
      </div>
    );
  }

  const passedCount = testResults.filter((r) => r.passed).length;
  const statusBadge =
    response.status >= 200 && response.status < 300
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
      : response.status >= 400
        ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
        : "bg-amber-500/15 text-amber-400 border-amber-500/30";

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-slate-950">
      {/* Status bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-3 py-1.5">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setTab("body")}
            className={`rounded px-2.5 py-1 text-xs font-medium transition ${
              tab === "body"
                ? "bg-slate-800 text-slate-100"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Body
          </button>
          <button
            onClick={() => setTab("headers")}
            className={`rounded px-2.5 py-1 text-xs font-medium transition ${
              tab === "headers"
                ? "bg-slate-800 text-slate-100"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Headers ({response.headers.length})
          </button>
          {testResults.length > 0 && (
            <button
              onClick={() => setTab("tests")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                tab === "tests"
                  ? "bg-slate-800 text-slate-100"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Tests
              <span
                className={`rounded px-1 text-[10px] font-mono ${
                  passedCount === testResults.length
                    ? "bg-emerald-500/20 text-emerald-400"
                    : "bg-rose-500/20 text-rose-400"
                }`}
              >
                {passedCount}/{testResults.length}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${statusBadge}`}
          >
            {response.status} {response.statusText}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            {response.durationMs} ms
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            {formatBytes(response.sizeBytes)}
          </span>
        </div>
      </div>

      {tab === "body" && (
        <>
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/70 bg-slate-900/40 px-3 py-1.5">
            <div className="flex items-center gap-2">
              {response.isJson && !isImage && (
                <div className="flex overflow-hidden rounded border border-slate-800">
                  {(
                    [
                      { id: "tree", label: "折叠树" },
                      { id: "pretty", label: "高亮" },
                      { id: "raw", label: "Raw" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setViewMode(m.id)}
                      className={`px-2 py-0.5 text-[11px] transition ${
                        viewMode === m.id
                          ? "bg-sky-500/20 text-sky-400"
                          : "bg-slate-900 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}

              {response.isJson && viewMode === "tree" && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      setExpandSignal((s) => ({
                        mode: "expand",
                        seq: (s?.seq ?? 0) + 1,
                      }))
                    }
                    title="全部展开"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  >
                    <ChevronsUpDown className="h-3 w-3" />
                    展开
                  </button>
                  <button
                    onClick={() =>
                      setExpandSignal((s) => ({
                        mode: "collapse",
                        seq: (s?.seq ?? 0) + 1,
                      }))
                    }
                    title="全部折叠"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  >
                    <ChevronsDownUp className="h-3 w-3" />
                    折叠
                  </button>
                </div>
              )}

              {!isImage && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="在响应中搜索..."
                    className="w-44 rounded border border-slate-800 bg-slate-950 py-0.5 pl-6 pr-2 text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-sky-500"
                  />
                </div>
              )}
              {search.trim() && !isImage && (
                <span className="text-[11px] text-slate-400">
                  {matchCount} 处匹配
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={handleSaveToFile}
                title="保存响应到文件"
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <Download className="h-3 w-3" />
                保存文件
              </button>
              {!isImage && (
                <button
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span className="text-emerald-400">已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      复制
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-auto p-3">
            {isImage ? (
              <div className="flex h-full flex-col items-center justify-center gap-3">
                <img
                  src={`data:${response.contentType};base64,${response.bodyBase64}`}
                  alt="response preview"
                  className="max-h-full max-w-full rounded border border-slate-800 object-contain"
                />
                <div className="text-[11px] text-slate-500">
                  {response.contentType} · {formatBytes(response.sizeBytes)}
                </div>
              </div>
            ) : response.isJson && viewMode === "tree" && parsedJson !== undefined ? (
              <JsonTreeViewer
                value={parsedJson}
                search={search}
                expandSignal={expandSignal}
              />
            ) : (
              <pre className="code-font whitespace-pre-wrap break-all font-mono leading-relaxed text-slate-200">
                {search.trim()
                  ? formattedBody
                      .split(
                        new RegExp(
                          `(${search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
                          "gi"
                        )
                      )
                      .map((part, idx) =>
                        part.toLowerCase() === search.trim().toLowerCase() ? (
                          <mark
                            key={idx}
                            className="rounded bg-amber-400/35 px-0.5 text-amber-100"
                          >
                            {part}
                          </mark>
                        ) : (
                          <React.Fragment key={idx}>{part}</React.Fragment>
                        )
                      )
                  : response.isJson && viewMode === "pretty"
                    ? highlightJsonLine(formattedBody)
                    : isMarkup && viewMode !== "raw"
                      ? highlightMarkup(formattedBody)
                      : formattedBody || "(空响应体)"}
              </pre>
            )}
          </div>
        </>
      )}

      {tab === "headers" && (
        <div className="flex-1 overflow-auto p-3">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-500">
                <th className="py-1.5 pr-4 font-medium">Header</th>
                <th className="py-1.5 font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {response.headers.map((h) => (
                <tr key={h.id} className="border-b border-slate-800/50">
                  <td className="py-1.5 pr-4 font-mono text-sky-400">{h.key}</td>
                  <td className="break-all py-1.5 font-mono text-slate-300">
                    {h.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "tests" && (
        <div className="flex-1 space-y-2 overflow-auto p-3">
          {testResults.map((res) => (
            <div
              key={res.ruleId}
              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                res.passed
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : "border-rose-500/30 bg-rose-500/10"
              }`}
            >
              {res.passed ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <div className="min-w-0 flex-1">
                <div className="font-mono font-medium text-slate-100">
                  {res.label}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {res.message}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
