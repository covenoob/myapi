import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Folder as FolderIcon,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
} from "lucide-react";
import { ApiRequest, Folder, HistoryItem, METHOD_COLOR } from "../types";

interface Props {
  width: number;
  folders: Folder[];
  requests: ApiRequest[];
  history: HistoryItem[];
  selectedId: string | null;
  onSelectRequest: (id: string) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onEditFolderAuth: (folder: Folder) => void;
  onCreateRequest: (folderId: string) => void;
  onDuplicateRequest: (id: string) => void;
  onDeleteRequest: (id: string) => void;
  onOpenHistory: (item: HistoryItem) => void;
  onClearHistory: () => void;
}

export const Sidebar: React.FC<Props> = ({
  width,
  folders,
  requests,
  history,
  selectedId,
  onSelectRequest,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onEditFolderAuth,
  onCreateRequest,
  onDuplicateRequest,
  onDeleteRequest,
  onOpenHistory,
  onClearHistory,
}) => {
  const [tab, setTab] = useState<"collections" | "history">("collections");
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  const q = search.trim().toLowerCase();

  const toggleFolder = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAddFolder = () => {
    onCreateFolder(`分组 ${folders.length + 1}`);
  };

  const startRename = (folder: Folder) => {
    setRenamingFolderId(folder.id);
    setRenameText(folder.name);
  };

  const commitRename = () => {
    if (renamingFolderId && renameText.trim()) {
      onRenameFolder(renamingFolderId, renameText.trim());
    }
    setRenamingFolderId(null);
  };

  const filteredRequests = (folderId: string) =>
    requests.filter(
      (r) =>
        r.folderId === folderId &&
        (!q ||
          r.name.toLowerCase().includes(q) ||
          r.url.toLowerCase().includes(q) ||
          r.method.toLowerCase().includes(q))
    );

  const filteredHistory = history.filter(
    (h) =>
      !q ||
      h.request.name.toLowerCase().includes(q) ||
      h.request.url.toLowerCase().includes(q) ||
      h.request.method.toLowerCase().includes(q)
  );

  return (
    <aside
      className="flex shrink-0 flex-col border-r border-slate-800 bg-slate-900/60"
      style={{ width }}
    >
      <div className="flex border-b border-slate-800 p-1.5 gap-1">
        <button
          onClick={() => setTab("collections")}
          className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
            tab === "collections"
              ? "bg-slate-800 text-slate-100"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          接口集合 ({requests.length})
        </button>
        <button
          onClick={() => setTab("history")}
          className={`flex-1 rounded-md py-1.5 text-xs font-medium transition inline-flex items-center justify-center gap-1 ${
            tab === "history"
              ? "bg-slate-800 text-slate-100"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Clock className="h-3 w-3" />
          历史 ({history.length})
        </button>
      </div>

      <div className="flex items-center gap-1.5 border-b border-slate-800 px-2.5 py-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索名称 / URL / Method"
            className="w-full rounded-md border border-slate-800 bg-slate-950 py-1 pl-7 pr-2 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-sky-500"
          />
        </div>
        {tab === "collections" ? (
          <button
            onClick={handleAddFolder}
            title="新建分组"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-800 bg-slate-950 text-slate-400 hover:border-sky-500/60 hover:text-sky-400"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            onClick={onClearHistory}
            title="清空历史"
            disabled={history.length === 0}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-800 bg-slate-950 text-slate-400 hover:border-rose-500/60 hover:text-rose-400 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {tab === "collections" ? (
          <div className="space-y-1">
            {folders.map((folder) => {
              const items = filteredRequests(folder.id);
              const isCollapsed = collapsed[folder.id] && !q;
              return (
                <div key={folder.id}>
                  <div className="group flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-slate-800/70">
                    <button
                      onClick={() => toggleFolder(folder.id)}
                      className="flex h-5 w-5 items-center justify-center text-slate-500 hover:text-slate-200"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <FolderIcon className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
                    {renamingFolderId === folder.id ? (
                      <input
                        autoFocus
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        onBlur={commitRename}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitRename();
                          if (e.key === "Escape") setRenamingFolderId(null);
                        }}
                        className="flex-1 rounded bg-slate-950 px-1.5 py-0.5 text-xs text-slate-100 outline-none ring-1 ring-sky-500"
                      />
                    ) : (
                      <span
                        onDoubleClick={() => startRename(folder)}
                        className="flex-1 truncate text-xs font-medium text-slate-300"
                      >
                        {folder.name}
                      </span>
                    )}
                    <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                      <button
                        onClick={() => onEditFolderAuth(folder)}
                        title="设置分组 Auth"
                        className={`rounded p-0.5 hover:bg-slate-700 ${
                          folder.auth && folder.auth.type !== "none"
                            ? "text-sky-400"
                            : "text-slate-400 hover:text-sky-400"
                        }`}
                      >
                        <Shield className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => onCreateRequest(folder.id)}
                        title="新建接口"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-sky-400"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => startRename(folder)}
                        title="重命名分组"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-slate-200"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => onDeleteFolder(folder.id)}
                        title="删除分组"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="ml-4 mt-0.5 space-y-0.5 border-l border-slate-800 pl-2">
                      {items.length === 0 ? (
                        <div className="px-2 py-1 text-[11px] text-slate-600">
                          {q ? "无匹配接口" : "空分组"}
                        </div>
                      ) : (
                        items.map((req) => {
                          const active = req.id === selectedId;
                          return (
                            <div
                              key={req.id}
                              onClick={() => onSelectRequest(req.id)}
                              className={`group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs transition ${
                                active
                                  ? "bg-sky-500/15 text-slate-100 ring-1 ring-sky-500/30"
                                  : "text-slate-300 hover:bg-slate-800/70"
                              }`}
                            >
                              <span
                                className={`w-11 shrink-0 font-mono text-[10px] font-bold ${METHOD_COLOR[req.method]}`}
                              >
                                {req.method}
                              </span>
                              <span className="flex-1 truncate">{req.name}</span>
                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDuplicateRequest(req.id);
                                  }}
                                  title="复制接口"
                                  className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-slate-100"
                                >
                                  <Copy className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteRequest(req.id);
                                  }}
                                  title="删除接口"
                                  className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-rose-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {folders.length === 0 && (
              <div className="px-3 py-8 text-center text-xs text-slate-500">
                点击上方文件夹图标新建分组
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            {filteredHistory.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-slate-500">
                暂无发送历史
              </div>
            ) : (
              filteredHistory.map((item) => {
                const statusColor =
                  item.status >= 200 && item.status < 300
                    ? "text-emerald-400"
                    : item.status >= 400
                      ? "text-rose-400"
                      : "text-amber-400";
                return (
                  <button
                    key={item.id}
                    onClick={() => onOpenHistory(item)}
                    className="w-full rounded-md border border-transparent px-2 py-1.5 text-left hover:border-slate-800 hover:bg-slate-800/70"
                  >
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`w-10 shrink-0 font-mono text-[10px] font-bold ${METHOD_COLOR[item.request.method]}`}
                      >
                        {item.request.method}
                      </span>
                      <span className="flex-1 truncate text-slate-200">
                        {item.request.name || item.request.url}
                      </span>
                      <span className={`font-mono text-[10px] ${statusColor}`}>
                        {item.status}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-500">
                      <span className="truncate pr-2 font-mono">
                        {item.request.url}
                      </span>
                      <span className="shrink-0">{item.durationMs}ms</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
