import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Check, Copy, Monitor, X } from "lucide-react";
import { GlobalSettings, ThemeMode } from "../types";

interface Props {
  settings: GlobalSettings;
  onSave: (next: GlobalSettings) => void;
  onClose: () => void;
}

const THEME_OPTIONS: {
  id: ThemeMode;
  label: string;
  desc: string;
  swatch: string;
}[] = [
  { id: "dark", label: "深邃暗夜", desc: "默认 Slate", swatch: "linear-gradient(135deg,#0f172a,#1e293b)" },
  { id: "light", label: "纯净浅色", desc: "明亮清晰", swatch: "linear-gradient(135deg,#f8fafc,#e2e8f0)" },
  { id: "system", label: "跟随系统", desc: "自动切换", swatch: "linear-gradient(135deg,#0f172a 50%,#f8fafc 50%)" },
  { id: "solarized", label: "暖纸护眼", desc: "柔和米黄", swatch: "linear-gradient(135deg,#fdf6e3,#eee8d5)" },
  { id: "ocean", label: "深海青蓝", desc: "冷调青暗", swatch: "linear-gradient(135deg,#061822,#0f3042)" },
  { id: "dracula", label: "Dracula 紫", desc: "经典紫夜", swatch: "linear-gradient(135deg,#1e1f29,#44475a)" },
  { id: "nord", label: "Nord 极光", desc: "冰灰蓝调", swatch: "linear-gradient(135deg,#242933,#434c5e)" },
  { id: "monokai", label: "Monokai 黑", desc: "暖调碳黑", swatch: "linear-gradient(135deg,#1e1f1c,#3e3d32)" },
];

export const SettingsModal: React.FC<Props> = ({ settings, onSave, onClose }) => {
  const [draft, setDraft] = useState<GlobalSettings>(settings);
  const [dataPath, setDataPath] = useState<string>("读取中...");
  const [copiedPath, setCopiedPath] = useState(false);

  useEffect(() => {
    invoke<string>("get_data_path")
      .then(setDataPath)
      .catch(() => setDataPath("无法获取路径"));
  }, []);

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(dataPath);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-100">全局设置</h2>
          <button
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto p-4 text-xs text-slate-300">
          {/* Theme */}
          <div className="space-y-2">
            <div className="font-medium text-slate-200">外观主题（8 款）</div>
            <div className="grid grid-cols-4 gap-2">
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setDraft({ ...draft, theme: opt.id })}
                  className={`flex flex-col items-start gap-1.5 rounded-lg border p-2 text-left transition ${
                    draft.theme === opt.id
                      ? "border-sky-500 bg-sky-500/15 ring-1 ring-sky-500/40"
                      : "border-slate-800 bg-slate-950 hover:border-slate-700"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className="h-4 w-7 rounded border border-slate-700/60"
                      style={{ background: opt.swatch }}
                    />
                    {opt.id === "system" && (
                      <Monitor className="h-3 w-3 text-slate-400" />
                    )}
                    {draft.theme === opt.id && (
                      <Check className="h-3 w-3 text-sky-400" />
                    )}
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-100">
                      {opt.label}
                    </div>
                    <div className="text-[10px] text-slate-500">{opt.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Font size */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-slate-200">代码字体大小 (px)</div>
              <div className="text-[11px] text-slate-500">
                应用于请求 Body 与响应内容显示
              </div>
            </div>
            <select
              value={draft.fontSize}
              onChange={(e) =>
                setDraft({ ...draft, fontSize: Number(e.target.value) })
              }
              className="w-28 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
            >
              {[11, 12, 13, 14, 15, 16].map((s) => (
                <option key={s} value={s} className="bg-slate-900">
                  {s} px
                </option>
              ))}
            </select>
          </div>

          {/* Default request settings */}
          <div className="space-y-2.5 border-t border-slate-800 pt-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              新建接口默认设置
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-slate-200">默认超时时间 (ms)</div>
                <div className="text-[11px] text-slate-500">默认 30000（30 秒）</div>
              </div>
              <input
                type="number"
                min={1000}
                step={1000}
                value={draft.defaultTimeoutMs}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    defaultTimeoutMs: Math.max(
                      1000,
                      Number(e.target.value) || 30000
                    ),
                  })
                }
                className="w-28 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-sky-500"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-md border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span>默认忽略 SSL 证书校验</span>
              <input
                type="checkbox"
                checked={draft.defaultIgnoreSsl}
                onChange={(e) =>
                  setDraft({ ...draft, defaultIgnoreSsl: e.target.checked })
                }
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-md border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span>默认自动跟随重定向</span>
              <input
                type="checkbox"
                checked={draft.defaultFollowRedirects}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    defaultFollowRedirects: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-sky-500"
              />
            </label>
          </div>

          {/* Data path */}
          <div className="space-y-1.5 border-t border-slate-800 pt-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              本地数据文件
            </div>
            <div className="flex items-center gap-2 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-2">
              <span className="flex-1 truncate font-mono text-[11px] text-slate-400">
                {dataPath}
              </span>
              <button
                onClick={handleCopyPath}
                className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[11px] text-sky-400 hover:bg-slate-800"
              >
                {copiedPath ? (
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
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-800 px-4 py-3">
          <button
            onClick={onClose}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            取消
          </button>
          <button
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-md bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
};
