import React, { useState } from "react";
import { Check, Copy, Loader2, Save, Send, Terminal } from "lucide-react";
import {
  ApiRequest,
  AuthType,
  BodyType,
  Environment,
  HTTP_METHODS,
  HttpMethod,
  METHOD_COLOR,
} from "../types";
import { toCurl } from "../utils/curl";
import { KeyValueTable } from "./KeyValueTable";

interface Props {
  request: ApiRequest;
  activeEnv?: Environment;
  dirty: boolean;
  sending: boolean;
  onChange: (next: ApiRequest) => void;
  onSave: () => void;
  onSend: () => void;
}

type EditorTab = "params" | "headers" | "auth" | "body" | "settings";

export const RequestEditor: React.FC<Props> = ({
  request,
  activeEnv,
  dirty,
  sending,
  onChange,
  onSave,
  onSend,
}) => {
  const [tab, setTab] = useState<EditorTab>("params");
  const [copiedCurl, setCopiedCurl] = useState(false);

  const patch = (partial: Partial<ApiRequest>) => {
    onChange({ ...request, ...partial, updatedAt: new Date().toISOString() });
  };

  const handleCopyCurl = async () => {
    try {
      const cmd = toCurl(request, activeEnv);
      await navigator.clipboard.writeText(cmd);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1500);
    } catch {
      // ignore clipboard error
    }
  };

  const formatJsonBody = () => {
    try {
      const parsed = JSON.parse(request.body);
      patch({ body: JSON.stringify(parsed, null, 2) });
    } catch {
      // keep raw
    }
  };

  const paramsCount = request.params.filter((p) => p.enabled && p.key.trim()).length;
  const headersCount = request.headers.filter((h) => h.enabled && h.key.trim()).length;

  return (
    <div className="flex h-1/2 min-h-[260px] flex-col border-b border-slate-800 bg-slate-950">
      {/* Name & quick actions */}
      <div className="flex items-center gap-2 border-b border-slate-800/80 px-3 py-1.5">
        <input
          type="text"
          value={request.name}
          onChange={(e) => patch({ name: e.target.value })}
          placeholder="接口名称"
          className="flex-1 bg-transparent text-xs font-medium text-slate-200 outline-none placeholder:text-slate-600 focus:text-white"
        />
        {dirty && (
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-400">
            未保存
          </span>
        )}
        <button
          onClick={handleCopyCurl}
          title="复制为 cURL"
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          {copiedCurl ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">已复制</span>
            </>
          ) : (
            <>
              <Terminal className="h-3 w-3" />
              复制 cURL
            </>
          )}
        </button>
        <button
          onClick={onSave}
          title="保存 (Cmd+S)"
          className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:border-slate-700 hover:bg-slate-800"
        >
          <Save className="h-3 w-3" />
          保存
        </button>
      </div>

      {/* URL bar */}
      <div className="flex items-center gap-2 px-3 py-2.5">
        <select
          value={request.method}
          onChange={(e) => patch({ method: e.target.value as HttpMethod })}
          className={`w-28 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 font-mono text-xs font-bold outline-none focus:border-sky-500 ${METHOD_COLOR[request.method]}`}
        >
          {HTTP_METHODS.map((m) => (
            <option key={m} value={m} className="bg-slate-900 text-slate-100">
              {m}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={request.url}
          onChange={(e) => patch({ url: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !sending) onSend();
          }}
          placeholder="输入 URL，支持 {{baseUrl}}/api/users"
          className="flex-1 rounded-md border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-sky-500"
        />

        <button
          onClick={onSend}
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-60"
        >
          {sending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          发送
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-800 px-3">
        {(
          [
            { id: "params", label: `Params${paramsCount ? ` (${paramsCount})` : ""}` },
            { id: "headers", label: `Headers${headersCount ? ` (${headersCount})` : ""}` },
            { id: "auth", label: `Auth${request.auth.type !== "none" ? " •" : ""}` },
            { id: "body", label: `Body${request.bodyType !== "none" ? " •" : ""}` },
            { id: "settings", label: "设置" },
          ] as { id: EditorTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-3 py-1.5 text-xs font-medium transition ${
              tab === t.id
                ? "border-sky-500 text-sky-400"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3">
        {tab === "params" && (
          <KeyValueTable
            items={request.params}
            onChange={(params) => patch({ params })}
            keyPlaceholder="参数名"
            valuePlaceholder="参数值（支持 {{var}}）"
          />
        )}

        {tab === "headers" && (
          <KeyValueTable
            items={request.headers}
            onChange={(headers) => patch({ headers })}
            keyPlaceholder="Header 名称"
            valuePlaceholder="Header 值（支持 {{var}}）"
          />
        )}

        {tab === "auth" && (
          <div className="max-w-lg space-y-3 text-xs">
            <div className="flex items-center gap-3">
              <label className="w-20 text-slate-400">认证方式</label>
              <select
                value={request.auth.type}
                onChange={(e) =>
                  patch({
                    auth: { ...request.auth, type: e.target.value as AuthType },
                  })
                }
                className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-slate-100 outline-none focus:border-sky-500"
              >
                <option value="none">No Auth</option>
                <option value="bearer">Bearer Token</option>
                <option value="basic">Basic Auth</option>
              </select>
            </div>

            {request.auth.type === "bearer" && (
              <div className="flex items-center gap-3">
                <label className="w-20 text-slate-400">Token</label>
                <input
                  type="text"
                  value={request.auth.token}
                  onChange={(e) =>
                    patch({ auth: { ...request.auth, token: e.target.value } })
                  }
                  placeholder="支持 {{token}}"
                  className="flex-1 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
                />
              </div>
            )}

            {request.auth.type === "basic" && (
              <>
                <div className="flex items-center gap-3">
                  <label className="w-20 text-slate-400">Username</label>
                  <input
                    type="text"
                    value={request.auth.username}
                    onChange={(e) =>
                      patch({
                        auth: { ...request.auth, username: e.target.value },
                      })
                    }
                    className="flex-1 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="w-20 text-slate-400">Password</label>
                  <input
                    type="password"
                    value={request.auth.password}
                    onChange={(e) =>
                      patch({
                        auth: { ...request.auth, password: e.target.value },
                      })
                    }
                    className="flex-1 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
                  />
                </div>
              </>
            )}

            <p className="text-[11px] text-slate-500">
              发送时会自动注入 Authorization Header（如已在 Headers 中手动指定，以 Headers 为准）。
            </p>
          </div>
        )}

        {tab === "body" && (
          <div className="flex h-full flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 text-xs">
                {(
                  [
                    { id: "none", label: "none" },
                    { id: "json", label: "JSON" },
                    { id: "urlencoded", label: "x-www-form-urlencoded" },
                    { id: "text", label: "text" },
                  ] as { id: BodyType; label: string }[]
                ).map((bt) => (
                  <label
                    key={bt.id}
                    className="flex cursor-pointer items-center gap-1.5 text-slate-300"
                  >
                    <input
                      type="radio"
                      name="bodyType"
                      checked={request.bodyType === bt.id}
                      onChange={() => patch({ bodyType: bt.id })}
                      className="accent-sky-500"
                    />
                    {bt.label}
                  </label>
                ))}
              </div>
              {request.bodyType === "json" && (
                <button
                  onClick={formatJsonBody}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-sky-400 hover:bg-slate-800"
                >
                  <Copy className="h-3 w-3" />
                  格式化 JSON
                </button>
              )}
            </div>

            {request.bodyType === "none" && (
              <div className="flex flex-1 items-center justify-center text-xs text-slate-600">
                当前请求不包含 Body
              </div>
            )}

            {(request.bodyType === "json" || request.bodyType === "text") && (
              <textarea
                value={request.body}
                onChange={(e) => patch({ body: e.target.value })}
                spellCheck={false}
                placeholder={
                  request.bodyType === "json"
                    ? '{\n  "key": "value"\n}'
                    : "输入纯文本 Body"
                }
                className="flex-1 resize-none rounded-md border border-slate-800 bg-slate-900 p-2.5 font-mono text-xs leading-relaxed text-slate-100 outline-none focus:border-sky-500"
              />
            )}

            {request.bodyType === "urlencoded" && (
              <KeyValueTable
                items={request.formData}
                onChange={(formData) => patch({ formData })}
                keyPlaceholder="表单字段名"
                valuePlaceholder="字段值"
              />
            )}
          </div>
        )}

        {tab === "settings" && (
          <div className="max-w-md space-y-3 text-xs text-slate-300">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-slate-200">请求超时时间 (ms)</div>
                <div className="text-[11px] text-slate-500">默认 30000（30 秒）</div>
              </div>
              <input
                type="number"
                min={1000}
                step={1000}
                value={request.settings.timeoutMs}
                onChange={(e) =>
                  patch({
                    settings: {
                      ...request.settings,
                      timeoutMs: Math.max(1000, Number(e.target.value) || 30000),
                    },
                  })
                }
                className="w-28 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-slate-800/80 bg-slate-900/40 px-3 py-2">
              <div>
                <div className="font-medium text-slate-200">忽略 SSL 证书校验</div>
                <div className="text-[11px] text-slate-500">
                  调试本地 https 自签名证书时开启
                </div>
              </div>
              <input
                type="checkbox"
                checked={request.settings.ignoreSsl}
                onChange={(e) =>
                  patch({
                    settings: {
                      ...request.settings,
                      ignoreSsl: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-slate-800/80 bg-slate-900/40 px-3 py-2">
              <div>
                <div className="font-medium text-slate-200">自动跟随重定向</div>
                <div className="text-[11px] text-slate-500">
                  遇到 301/302 最多跟随 10 次
                </div>
              </div>
              <input
                type="checkbox"
                checked={request.settings.followRedirects}
                onChange={(e) =>
                  patch({
                    settings: {
                      ...request.settings,
                      followRedirects: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-sky-500"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
