import React, { useMemo, useState } from "react";
import { Check, Copy, Search } from "lucide-react";
import { HttpResponseOutput } from "../types";

interface Props {
  response: HttpResponseOutput | null;
  error: string | null;
  loading: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ResponseViewer: React.FC<Props> = ({ response, error, loading }) => {
  const [tab, setTab] = useState<"body" | "headers">("body");
  const [pretty, setPretty] = useState(true);
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);

  const formattedBody = useMemo(() => {
    if (!response) return "";
    if (pretty && response.isJson) {
      try {
        return JSON.stringify(JSON.parse(response.body), null, 2);
      } catch {
        return response.body;
      }
    }
    return response.body;
  }, [response, pretty]);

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

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-950/60 text-xs text-slate-400">
        正在发送请求...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 bg-slate-950/60 px-6 text-center">
        <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 font-mono text-xs text-rose-300">
          {error}
        </div>
      </div>
    );
  }

  if (!response) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-950/60 text-xs text-slate-500">
        点击「发送」或按 Enter 查看响应结果
      </div>
    );
  }

  const statusBadge =
    response.status >= 200 && response.status < 300
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
      : response.status >= 400
        ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
        : "bg-amber-500/15 text-amber-400 border-amber-500/30";

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-slate-950">
      {/* Status bar */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5">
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

      {tab === "body" ? (
        <>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/70 bg-slate-900/40 px-3 py-1.5">
            <div className="flex items-center gap-2">
              {response.isJson && (
                <button
                  onClick={() => setPretty((v) => !v)}
                  className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300 hover:border-slate-700"
                >
                  {pretty ? "Pretty JSON" : "Raw"}
                </button>
              )}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="在响应中搜索..."
                  className="w-48 rounded border border-slate-800 bg-slate-950 py-0.5 pl-6 pr-2 text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-sky-500"
                />
              </div>
              {search.trim() && (
                <span className="text-[11px] text-slate-400">
                  {matchCount} 处匹配
                </span>
              )}
            </div>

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
                  复制响应
                </>
              )}
            </button>
          </div>

          <div className="flex-1 overflow-auto p-3">
            <pre className="whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-slate-200">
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
                : formattedBody || "(空响应体)"}
            </pre>
          </div>
        </>
      ) : (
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
    </div>
  );
};
