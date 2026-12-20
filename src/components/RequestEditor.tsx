import React, { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  FileUp,
  Loader2,
  Plus,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import {
  ApiRequest,
  AuthConfig,
  BodyType,
  createEmptyFormField,
  createEmptyTestRule,
  Environment,
  FormField,
  HTTP_METHODS,
  HttpMethod,
  KeyValue,
  METHOD_COLOR,
  TestOperator,
  TestRule,
  TestTarget,
  uid,
} from "../types";
import { buildEnvMap, extractTemplateVars } from "../utils/snippets";
import { AuthEditor } from "./AuthEditor";
import { KeyValueTable } from "./KeyValueTable";

interface Props {
  request: ApiRequest;
  activeEnv?: Environment;
  folderAuth?: AuthConfig | null;
  dirty: boolean;
  sending: boolean;
  heightPct: number;
  onChange: (next: ApiRequest) => void;
  onSave: () => void;
  onSend: () => void;
  onOpenSnippet: () => void;
}

type EditorTab = "params" | "auth" | "headers" | "body" | "tests" | "settings";

function parseQueryToParams(url: string): { base: string; params: KeyValue[] } | null {
  const qIdx = url.indexOf("?");
  if (qIdx < 0) return null;
  const base = url.slice(0, qIdx);
  const queryStr = url.slice(qIdx + 1).split("#")[0];
  const params: KeyValue[] = [];
  if (queryStr.trim()) {
    for (const pair of queryStr.split("&")) {
      if (!pair) continue;
      const eq = pair.indexOf("=");
      const key = eq >= 0 ? pair.slice(0, eq) : pair;
      const value = eq >= 0 ? pair.slice(eq + 1) : "";
      try {
        params.push({
          id: uid(),
          key: decodeURIComponent(key),
          value: decodeURIComponent(value),
          enabled: true,
        });
      } catch {
        params.push({ id: uid(), key, value, enabled: true });
      }
    }
  }
  return { base, params };
}

function buildUrlWithParams(baseUrl: string, params: KeyValue[]): string {
  const base = baseUrl.split("?")[0];
  const enabled = params.filter((p) => p.enabled && p.key.trim());
  if (enabled.length === 0) return base;
  const qs = enabled.map((p) => `${p.key.trim()}=${p.value}`).join("&");
  return `${base}?${qs}`;
}

export const RequestEditor: React.FC<Props> = ({
  request,
  activeEnv,
  folderAuth,
  dirty,
  sending,
  heightPct,
  onChange,
  onSave,
  onSend,
  onOpenSnippet,
}) => {
  const [tab, setTab] = useState<EditorTab>("params");

  const patch = (partial: Partial<ApiRequest>) => {
    onChange({ ...request, ...partial, updatedAt: new Date().toISOString() });
  };

  const handleUrlChange = (nextUrl: string) => {
    if (nextUrl.includes("?")) {
      const parsed = parseQueryToParams(nextUrl);
      if (parsed) {
        patch({ url: nextUrl, params: parsed.params });
        return;
      }
    }
    patch({ url: nextUrl });
  };

  const handleParamsChange = (nextParams: KeyValue[]) => {
    if (request.url.includes("?") || nextParams.some((p) => p.enabled && p.key.trim())) {
      patch({
        params: nextParams,
        url: buildUrlWithParams(request.url, nextParams),
      });
    } else {
      patch({ params: nextParams });
    }
  };

  const formatJsonBody = () => {
    try {
      patch({ body: JSON.stringify(JSON.parse(request.body), null, 2) });
    } catch {
      // keep raw
    }
  };

  const minifyJsonBody = () => {
    try {
      patch({ body: JSON.stringify(JSON.parse(request.body)) });
    } catch {
      // keep raw
    }
  };

  const jsonValidation = useMemo(() => {
    if (request.bodyType !== "json" || !request.body.trim()) return null;
    try {
      JSON.parse(request.body);
      return { ok: true, message: "JSON 格式有效" };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  }, [request.bodyType, request.body]);

  const envMap = useMemo(() => buildEnvMap(activeEnv), [activeEnv]);
  const urlVars = useMemo(() => extractTemplateVars(request.url), [request.url]);

  const pickFile = async (): Promise<string | null> => {
    const selected = await open({ multiple: false });
    if (typeof selected === "string") return selected;
    return null;
  };

  const updateMultipartField = (id: string, p: Partial<FormField>) => {
    patch({
      multipartData: request.multipartData.map((f) =>
        f.id === id ? { ...f, ...p } : f
      ),
    });
  };

  const updateTestRule = (id: string, p: Partial<TestRule>) => {
    patch({
      tests: request.tests.map((t) => (t.id === id ? { ...t, ...p } : t)),
    });
  };

  const paramsCount = request.params.filter((p) => p.enabled && p.key.trim()).length;
  const headersCount = request.headers.filter((h) => h.enabled && h.key.trim()).length;
  const testsCount = request.tests.filter((t) => t.enabled).length;
  const lineCount = useMemo(
    () => Math.max(1, (request.body || "").split("\n").length),
    [request.body]
  );

  return (
    <div
      className="flex min-h-[180px] shrink-0 flex-col bg-slate-950"
      style={{ height: `${heightPct}%` }}
    >
      {/* Name & quick actions */}
      <div className="flex shrink-0 items-center gap-2 border-b border-slate-800/80 px-3 py-1.5">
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
          onClick={onOpenSnippet}
          title="导出代码 (cURL / fetch / axios / Python / Go)"
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <Code2 className="h-3 w-3" />
          代码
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
      <div className="shrink-0 px-3 py-2">
        <div className="flex items-center gap-2">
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
            onChange={(e) => handleUrlChange(e.target.value)}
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

        {/* Live environment variable preview */}
        {urlVars.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
            {urlVars.map((v) => {
              const resolved = envMap.get(v);
              const missing = resolved === undefined;
              return (
                <span
                  key={v}
                  title={missing ? "当前环境中未定义该变量" : resolved}
                  className={`inline-flex max-w-[320px] items-center gap-1 truncate rounded border px-1.5 py-0.5 font-mono ${
                    missing
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-400"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                  }`}
                >
                  <span>{`{{${v}}}`}</span>
                  <span className="opacity-60">→</span>
                  <span className="truncate">
                    {missing ? "未定义" : resolved || "(空)"}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Tabs (Postman order: Params | Auth | Headers | Body | Tests | Settings) */}
      <div className="flex shrink-0 items-center gap-1 border-b border-slate-800 px-3">
        {(
          [
            { id: "params", label: `Params${paramsCount ? ` (${paramsCount})` : ""}` },
            { id: "auth", label: `Auth${request.auth.type !== "none" ? " •" : ""}` },
            { id: "headers", label: `Headers${headersCount ? ` (${headersCount})` : ""}` },
            { id: "body", label: `Body${request.bodyType !== "none" ? " •" : ""}` },
            { id: "tests", label: `Tests${testsCount ? ` (${testsCount})` : ""}` },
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
            onChange={handleParamsChange}
            keyPlaceholder="参数名"
            valuePlaceholder="参数值（支持 {{var}}）"
          />
        )}

        {tab === "auth" && (
          <AuthEditor
            auth={request.auth}
            allowInherit
            parentAuth={folderAuth}
            onChange={(auth) => patch({ auth })}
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

        {tab === "body" && (
          <div className="flex h-full flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {(
                  [
                    { id: "none", label: "none" },
                    { id: "json", label: "JSON" },
                    { id: "urlencoded", label: "x-www-form-urlencoded" },
                    { id: "multipart", label: "form-data (文件)" },
                    { id: "binary", label: "binary" },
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
                <div className="flex items-center gap-2">
                  {jsonValidation && (
                    <span
                      title={jsonValidation.message}
                      className={`inline-flex items-center gap-1 text-[11px] ${
                        jsonValidation.ok ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {jsonValidation.ok ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertCircle className="h-3 w-3" />
                      )}
                      {jsonValidation.ok ? "有效" : "语法错误"}
                    </span>
                  )}
                  <button
                    onClick={formatJsonBody}
                    className="rounded px-2 py-0.5 text-[11px] text-sky-400 hover:bg-slate-800"
                  >
                    格式化
                  </button>
                  <button
                    onClick={minifyJsonBody}
                    className="rounded px-2 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  >
                    压缩
                  </button>
                </div>
              )}
            </div>

            {request.bodyType === "none" && (
              <div className="flex flex-1 items-center justify-center text-xs text-slate-600">
                当前请求不包含 Body
              </div>
            )}

            {(request.bodyType === "json" || request.bodyType === "text") && (
              <div className="flex flex-1 overflow-hidden rounded-md border border-slate-800 bg-slate-900 focus-within:border-sky-500">
                <div className="code-font select-none border-r border-slate-800 bg-slate-950/60 px-2 py-2.5 text-right font-mono leading-relaxed text-slate-600">
                  {Array.from({ length: lineCount }).map((_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                <textarea
                  value={request.body}
                  onChange={(e) => patch({ body: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Tab") {
                      e.preventDefault();
                      const el = e.currentTarget;
                      const start = el.selectionStart;
                      const end = el.selectionEnd;
                      const next =
                        request.body.slice(0, start) + "  " + request.body.slice(end);
                      patch({ body: next });
                      requestAnimationFrame(() => {
                        el.selectionStart = el.selectionEnd = start + 2;
                      });
                    }
                  }}
                  spellCheck={false}
                  placeholder={
                    request.bodyType === "json"
                      ? '{\n  "key": "value"\n}'
                      : "输入纯文本 Body"
                  }
                  className="code-font flex-1 resize-none bg-transparent p-2.5 font-mono leading-relaxed text-slate-100 outline-none"
                />
              </div>
            )}

            {request.bodyType === "urlencoded" && (
              <KeyValueTable
                items={request.formData}
                onChange={(formData) => patch({ formData })}
                keyPlaceholder="表单字段名"
                valuePlaceholder="字段值"
              />
            )}

            {request.bodyType === "multipart" && (
              <div className="space-y-1.5">
                {request.multipartData.map((field) => (
                  <div
                    key={field.id}
                    className="grid grid-cols-[24px_1fr_80px_1.5fr_30px] items-center gap-2"
                  >
                    <input
                      type="checkbox"
                      checked={field.enabled}
                      onChange={(e) =>
                        updateMultipartField(field.id, { enabled: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-sky-500"
                    />
                    <input
                      type="text"
                      value={field.key}
                      placeholder="字段名"
                      onChange={(e) =>
                        updateMultipartField(field.id, { key: e.target.value })
                      }
                      className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
                    />
                    <select
                      value={field.fieldType}
                      onChange={(e) =>
                        updateMultipartField(field.id, {
                          fieldType: e.target.value as "text" | "file",
                        })
                      }
                      className="rounded-md border border-slate-800 bg-slate-900 px-1.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-500"
                    >
                      <option value="text" className="bg-slate-900">
                        Text
                      </option>
                      <option value="file" className="bg-slate-900">
                        File
                      </option>
                    </select>
                    {field.fieldType === "file" ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const p = await pickFile();
                            if (p) updateMultipartField(field.id, { filePath: p });
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-500 hover:text-sky-400"
                        >
                          <FileUp className="h-3.5 w-3.5" />
                          选择文件
                        </button>
                        <span className="truncate font-mono text-[11px] text-slate-400">
                          {field.filePath || "未选择"}
                        </span>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={field.value}
                        placeholder="字段值（支持 {{var}}）"
                        onChange={(e) =>
                          updateMultipartField(field.id, { value: e.target.value })
                        }
                        className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        patch({
                          multipartData: request.multipartData.filter(
                            (f) => f.id !== field.id
                          ),
                        })
                      }
                      className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      multipartData: [
                        ...request.multipartData,
                        createEmptyFormField("text"),
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-700 px-2.5 py-1 text-xs text-slate-400 hover:border-sky-500/60 hover:text-sky-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加字段
                </button>
              </div>
            )}

            {request.bodyType === "binary" && (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-slate-800 p-6 text-xs">
                <button
                  type="button"
                  onClick={async () => {
                    const p = await pickFile();
                    if (p) patch({ binaryPath: p });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500"
                >
                  <FileUp className="h-4 w-4" />
                  选择要上传的文件
                </button>
                <div className="max-w-full truncate font-mono text-[11px] text-slate-400">
                  {request.binaryPath || "未选择文件（data.json 仅保存路径，不存文件内容）"}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "tests" && (
          <div className="space-y-2 text-xs">
            <div className="text-[11px] text-slate-500">
              发送请求后自动执行以下断言，结果将显示在响应区 Tests 标签中。
            </div>
            {request.tests.map((rule) => {
              const isJsonPath = rule.target === "jsonPath";
              return (
                <div
                  key={rule.id}
                  className={`grid items-center gap-2 ${
                    isJsonPath
                      ? "grid-cols-[24px_112px_1fr_84px_1fr_30px]"
                      : "grid-cols-[24px_124px_88px_1fr_30px]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) =>
                      updateTestRule(rule.id, { enabled: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-sky-500"
                  />
                  <select
                    value={rule.target}
                    onChange={(e) => {
                      const nextTarget = e.target.value as TestTarget;
                      const patchRule: Partial<TestRule> = { target: nextTarget };
                      if (nextTarget === "duration") {
                        patchRule.operator = "lt";
                        patchRule.expected = "500";
                      } else if (nextTarget === "status") {
                        patchRule.operator = "eq";
                        patchRule.expected = "200";
                      }
                      updateTestRule(rule.id, patchRule);
                    }}
                    className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-sky-500"
                  >
                    <option value="status" className="bg-slate-900">
                      Status Code
                    </option>
                    <option value="duration" className="bg-slate-900">
                      耗时 (ms)
                    </option>
                    <option value="body" className="bg-slate-900">
                      Body 文本
                    </option>
                    <option value="jsonPath" className="bg-slate-900">
                      JSON 路径
                    </option>
                  </select>
                  {isJsonPath && (
                    <input
                      type="text"
                      value={rule.property}
                      placeholder="例如 $.code 或 $.data[0].id"
                      onChange={(e) =>
                        updateTestRule(rule.id, { property: e.target.value })
                      }
                      className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
                    />
                  )}
                  <select
                    value={rule.operator}
                    onChange={(e) =>
                      updateTestRule(rule.id, {
                        operator: e.target.value as TestOperator,
                      })
                    }
                    className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-sky-500"
                  >
                    <option value="eq" className="bg-slate-900">
                      ==
                    </option>
                    <option value="neq" className="bg-slate-900">
                      !=
                    </option>
                    <option value="gt" className="bg-slate-900">
                      &gt;
                    </option>
                    <option value="lt" className="bg-slate-900">
                      &lt;
                    </option>
                    <option value="contains" className="bg-slate-900">
                      包含
                    </option>
                    <option value="exists" className="bg-slate-900">
                      存在
                    </option>
                  </select>
                  <input
                    type="text"
                    disabled={rule.operator === "exists"}
                    value={rule.expected}
                    placeholder={
                      rule.target === "duration"
                        ? "例如 500 (ms)"
                        : rule.target === "status"
                          ? "例如 200"
                          : "期望值"
                    }
                    onChange={(e) =>
                      updateTestRule(rule.id, { expected: e.target.value })
                    }
                    className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500 disabled:opacity-40"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        tests: request.tests.filter((t) => t.id !== rule.id),
                      })
                    }
                    className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() =>
                patch({ tests: [...request.tests, createEmptyTestRule()] })
              }
              className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-700 px-2.5 py-1 text-xs text-slate-400 hover:border-sky-500/60 hover:text-sky-400"
            >
              <Plus className="h-3.5 w-3.5" />
              添加断言
            </button>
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
