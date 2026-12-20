import React, { useMemo, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { ApiRequest, AuthConfig, Environment } from "../types";
import { generateSnippet, SnippetLang } from "../utils/snippets";

interface Props {
  request: ApiRequest;
  activeEnv?: Environment;
  folderAuth?: AuthConfig | null;
  onClose: () => void;
}

const LANGS: { id: SnippetLang; label: string }[] = [
  { id: "curl", label: "cURL" },
  { id: "fetch", label: "JS fetch" },
  { id: "axios", label: "axios" },
  { id: "python", label: "Python requests" },
  { id: "go", label: "Go net/http" },
];

export const CodeSnippetModal: React.FC<Props> = ({
  request,
  activeEnv,
  folderAuth,
  onClose,
}) => {
  const [lang, setLang] = useState<SnippetLang>("curl");
  const [copied, setCopied] = useState(false);

  const code = useMemo(
    () => generateSnippet(lang, request, activeEnv, folderAuth),
    [lang, request, activeEnv, folderAuth]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-100">导出请求代码</h2>
          <button
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
          <div className="flex items-center gap-1">
            {LANGS.map((l) => (
              <button
                key={l.id}
                onClick={() => setLang(l.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  lang === l.id
                    ? "bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">已复制</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                复制代码
              </>
            )}
          </button>
        </div>

        <div className="max-h-[420px] overflow-auto bg-slate-950 p-4">
          <pre className="code-font whitespace-pre-wrap break-all font-mono leading-relaxed text-slate-200">
            {code}
          </pre>
        </div>
      </div>
    </div>
  );
};
