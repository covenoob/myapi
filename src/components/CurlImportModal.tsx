import React, { useState } from "react";
import { Terminal, X } from "lucide-react";
import { ApiRequest, Folder } from "../types";
import { parseCurl } from "../utils/curl";

interface Props {
  folders: Folder[];
  onClose: () => void;
  onImport: (req: ApiRequest) => void;
}

export const CurlImportModal: React.FC<Props> = ({
  folders,
  onClose,
  onImport,
}) => {
  const [text, setText] = useState("");
  const [folderId, setFolderId] = useState(folders[0]?.id || "");
  const [error, setError] = useState<string | null>(null);

  const handleParse = () => {
    setError(null);
    if (!folderId) {
      setError("请先创建一个分组");
      return;
    }
    try {
      const req = parseCurl(text, folderId);
      onImport(req);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">从 cURL 导入</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">导入到分组：</span>
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-slate-100 outline-none focus:border-sky-500"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            spellCheck={false}
            placeholder={`粘贴 cURL 命令，例如：\ncurl -X POST 'https://httpbin.org/post' \\\n  -H 'Content-Type: application/json' \\\n  -d '{"hello": "world"}'`}
            className="w-full resize-none rounded-md border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
          />

          {error && (
            <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-4 py-2.5">
          <button
            onClick={onClose}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            取消
          </button>
          <button
            onClick={handleParse}
            className="rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
          >
            解析并导入
          </button>
        </div>
      </div>
    </div>
  );
};
