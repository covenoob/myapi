import React, { useState } from "react";
import { Eye, EyeOff, Shield } from "lucide-react";
import { AuthConfig, AuthType } from "../types";

interface Props {
  auth: AuthConfig;
  allowInherit?: boolean;
  parentAuth?: AuthConfig | null;
  onChange: (next: AuthConfig) => void;
}

const AUTH_OPTIONS: { id: AuthType; label: string; desc: string }[] = [
  { id: "inherit", label: "Inherit auth from parent", desc: "继承所属分组的认证配置" },
  { id: "none", label: "No Auth", desc: "此请求不附加任何认证信息" },
  { id: "apikey", label: "API Key", desc: "将 Key/Value 添加到 Header 或 Query" },
  { id: "bearer", label: "Bearer Token", desc: "在 Authorization Header 中附加 Bearer Token" },
  { id: "basic", label: "Basic Auth", desc: "以 Base64 编码 Username:Password 附加到 Header" },
];

export const AuthEditor: React.FC<Props> = ({
  auth,
  allowInherit = true,
  parentAuth,
  onChange,
}) => {
  const [showSecret, setShowSecret] = useState(false);

  const options = allowInherit
    ? AUTH_OPTIONS
    : AUTH_OPTIONS.filter((o) => o.id !== "inherit");
  const currentMeta = options.find((o) => o.id === auth.type) || options[0];

  const patch = (partial: Partial<AuthConfig>) => {
    onChange({ ...auth, ...partial });
  };

  return (
    <div className="grid h-full min-h-[140px] grid-cols-[220px_1fr] gap-4 text-xs">
      {/* Left column: Type selector (Postman-style) */}
      <div className="flex flex-col gap-2 border-r border-slate-800 pr-4">
        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Auth Type
        </label>
        <select
          value={auth.type}
          onChange={(e) => patch({ type: e.target.value as AuthType })}
          className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-sky-500"
        >
          {options.map((opt) => (
            <option key={opt.id} value={opt.id} className="bg-slate-900">
              {opt.label}
            </option>
          ))}
        </select>
        <p className="text-[11px] leading-relaxed text-slate-500">
          {currentMeta?.desc}
        </p>
        {auth.type !== "none" && (
          <div className="mt-1 inline-flex items-center gap-1.5 rounded bg-sky-500/10 px-2 py-1 text-[10px] text-sky-400">
            <Shield className="h-3 w-3 shrink-0" />
            <span>
              {auth.type === "apikey" && auth.addTo === "query"
                ? "发送时自动追加到 URL Query"
                : "发送时自动附加到 Headers"}
            </span>
          </div>
        )}
      </div>

      {/* Right column: Parameters */}
      <div className="flex flex-col justify-start space-y-3 pt-1">
        {auth.type === "none" && (
          <div className="py-6 text-slate-500">
            当前请求不使用认证。如已在 Headers 中手动指定 Authorization，以 Headers 为准。
          </div>
        )}

        {auth.type === "inherit" && (
          <div className="space-y-2 rounded-md border border-slate-800 bg-slate-900/40 p-3">
            <div className="font-medium text-slate-200">
              继承自所属分组的 Auth 配置
            </div>
            {parentAuth && parentAuth.type !== "none" ? (
              <div className="text-[11px] text-emerald-400">
                当前分组使用：{" "}
                <span className="font-mono font-semibold">
                  {AUTH_OPTIONS.find((o) => o.id === parentAuth.type)?.label ||
                    parentAuth.type}
                </span>
                {parentAuth.type === "apikey" && parentAuth.apiKey && (
                  <span className="ml-1 text-slate-400">
                    ({parentAuth.apiKey} → {parentAuth.addTo})
                  </span>
                )}
              </div>
            ) : (
              <div className="text-[11px] text-slate-500">
                所属分组暂未配置认证。可在左侧分组 hover 后点击盾牌图标设置。
              </div>
            )}
          </div>
        )}

        {auth.type === "apikey" && (
          <div className="max-w-md space-y-2.5">
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <label className="text-slate-400">Key</label>
              <input
                type="text"
                value={auth.apiKey}
                onChange={(e) => patch({ apiKey: e.target.value })}
                placeholder="例如 X-API-Key"
                className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
              />
            </div>
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <label className="text-slate-400">Value</label>
              <div className="relative">
                <input
                  type={showSecret ? "text" : "password"}
                  value={auth.apiValue}
                  onChange={(e) => patch({ apiValue: e.target.value })}
                  placeholder="支持 {{apiKey}}"
                  className="w-full rounded-md border border-slate-800 bg-slate-900 py-1.5 pl-2.5 pr-8 font-mono text-slate-100 outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                >
                  {showSecret ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <label className="text-slate-400">Add to</label>
              <select
                value={auth.addTo || "header"}
                onChange={(e) =>
                  patch({ addTo: e.target.value as "header" | "query" })
                }
                className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-slate-100 outline-none focus:border-sky-500"
              >
                <option value="header" className="bg-slate-900">
                  Header
                </option>
                <option value="query" className="bg-slate-900">
                  Query Params
                </option>
              </select>
            </div>
          </div>
        )}

        {auth.type === "bearer" && (
          <div className="max-w-md space-y-2.5">
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <label className="text-slate-400">Token</label>
              <div className="relative">
                <input
                  type={showSecret ? "text" : "password"}
                  value={auth.token}
                  onChange={(e) => patch({ token: e.target.value })}
                  placeholder="支持 {{token}}"
                  className="w-full rounded-md border border-slate-800 bg-slate-900 py-1.5 pl-2.5 pr-8 font-mono text-slate-100 outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                >
                  {showSecret ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
            <p className="pl-[98px] text-[11px] text-slate-500">
              发送 Header：<code className="text-sky-400">Authorization: Bearer &lt;token&gt;</code>
            </p>
          </div>
        )}

        {auth.type === "basic" && (
          <div className="max-w-md space-y-2.5">
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <label className="text-slate-400">Username</label>
              <input
                type="text"
                value={auth.username}
                onChange={(e) => patch({ username: e.target.value })}
                placeholder="支持 {{username}}"
                className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
              />
            </div>
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <label className="text-slate-400">Password</label>
              <div className="relative">
                <input
                  type={showSecret ? "text" : "password"}
                  value={auth.password}
                  onChange={(e) => patch({ password: e.target.value })}
                  placeholder="支持 {{password}}"
                  className="w-full rounded-md border border-slate-800 bg-slate-900 py-1.5 pl-2.5 pr-8 font-mono text-slate-100 outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                >
                  {showSecret ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
