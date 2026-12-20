import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  ChevronDown,
  Download,
  Globe,
  Plus,
  Settings,
  Terminal,
  Upload,
  X,
} from "lucide-react";
import {
  ApiRequest,
  AuthConfig,
  createEmptyAuth,
  createNewRequest,
  DEFAULT_GLOBAL_SETTINGS,
  Environment,
  Folder,
  GlobalSettings,
  HistoryItem,
  HttpResponseOutput,
  METHOD_COLOR,
  TestResult,
  uid,
  Workspace,
} from "./types";
import { evaluateTests } from "./utils/tests";
import { AuthEditor } from "./components/AuthEditor";
import { CodeSnippetModal } from "./components/CodeSnippetModal";
import { CurlImportModal } from "./components/CurlImportModal";
import { EnvModal } from "./components/EnvModal";
import { RequestEditor } from "./components/RequestEditor";
import { ResponseViewer } from "./components/ResponseViewer";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar } from "./components/Sidebar";

interface OpenTab {
  tabId: string;
  requestId: string | null;
  draft: ApiRequest;
  dirty: boolean;
  response: HttpResponseOutput | null;
  error: string | null;
  testResults: TestResult[];
}

function normalizeRequest(r: Partial<ApiRequest> & Pick<ApiRequest, "id" | "folderId" | "name" | "method" | "url">): ApiRequest {
  return {
    id: r.id,
    folderId: r.folderId,
    name: r.name,
    method: r.method,
    url: r.url,
    params: r.params ?? [],
    headers: r.headers ?? [],
    auth: { ...createEmptyAuth("none"), ...(r.auth ?? {}) },
    bodyType: r.bodyType ?? "none",
    body: r.body ?? "",
    formData: r.formData ?? [],
    multipartData: r.multipartData ?? [],
    binaryPath: r.binaryPath ?? "",
    tests: r.tests ?? [],
    settings: {
      timeoutMs: r.settings?.timeoutMs ?? 30000,
      ignoreSsl: r.settings?.ignoreSsl ?? false,
      followRedirects: r.settings?.followRedirects ?? true,
    },
    updatedAt: r.updatedAt ?? new Date().toISOString(),
  };
}

function normalizeWorkspace(ws: Workspace): Workspace {
  return {
    ...ws,
    settings: { ...DEFAULT_GLOBAL_SETTINGS, ...(ws.settings ?? {}) },
    folders: (ws.folders ?? []).map((f) => ({
      ...f,
      auth: f.auth ? { ...createEmptyAuth("none"), ...f.auth } : null,
    })),
    requests: (ws.requests ?? []).map(normalizeRequest),
    history: (ws.history ?? []).map((h) => ({
      ...h,
      request: normalizeRequest(h.request),
    })),
  };
}

function applyTheme(settings: GlobalSettings) {
  const root = document.documentElement;
  root.style.setProperty("--code-font-size", `${settings.fontSize || 12}px`);
  let resolved: string = settings.theme || "dark";
  if (resolved === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }
  root.dataset.theme = resolved;
}

export function App() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [sendingTabId, setSendingTabId] = useState<string | null>(null);

  const [showEnvModal, setShowEnvModal] = useState(false);
  const [showCurlModal, setShowCurlModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showSnippetModal, setShowSnippetModal] = useState(false);
  const [editingFolderAuth, setEditingFolderAuth] = useState<Folder | null>(null);
  const [folderAuthDraft, setFolderAuthDraft] = useState<AuthConfig>(
    createEmptyAuth("none")
  );
  const [showTabMenu, setShowTabMenu] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [splitRatio, setSplitRatio] = useState<number>(() => {
    const saved = Number(localStorage.getItem("myapi.splitRatio"));
    return saved >= 20 && saved <= 80 ? saved : 50;
  });
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem("myapi.sidebarWidth"));
    return saved >= 200 && saved <= 480 ? saved : 276;
  });

  const mainRef = useRef<HTMLDivElement | null>(null);
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const tabMenuRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  useEffect(() => {
    invoke<Workspace>("load_workspace")
      .then((raw) => {
        const ws = normalizeWorkspace(raw);
        setWorkspace(ws);
        applyTheme(ws.settings);
        if (ws.requests.length > 0) {
          const first = ws.requests[0];
          const tabId = uid();
          setTabs([
            {
              tabId,
              requestId: first.id,
              draft: JSON.parse(JSON.stringify(first)),
              dirty: false,
              response: null,
              error: null,
              testResults: [],
            },
          ]);
          setActiveTabId(tabId);
        }
      })
      .catch((err) => {
        showToast(`加载数据失败：${String(err)}`);
      });
  }, []);

  useEffect(() => {
    if (!workspace) return;
    applyTheme(workspace.settings);
    if (workspace.settings.theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      const handler = () => applyTheme(workspace.settings);
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, [workspace?.settings]);

  useEffect(() => {
    if (!activeTabId || !tabStripRef.current) return;
    const el = tabStripRef.current.querySelector(
      `[data-tab-id="${activeTabId}"]`
    ) as HTMLElement | null;
    el?.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
  }, [activeTabId]);

  useEffect(() => {
    if (!showTabMenu) return;
    const onDown = (e: MouseEvent) => {
      if (tabMenuRef.current && !tabMenuRef.current.contains(e.target as Node)) {
        setShowTabMenu(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [showTabMenu]);

  const activeTab = tabs.find((t) => t.tabId === activeTabId) || null;
  const activeEnv: Environment | undefined = workspace?.environments.find(
    (e) => e.id === workspace.activeEnvId
  );
  const activeFolderAuth: AuthConfig | null = activeTab
    ? workspace?.folders.find((f) => f.id === activeTab.draft.folderId)?.auth ??
      null
    : null;

  const persistWorkspace = async (next: Workspace) => {
    setWorkspace(next);
    try {
      await invoke("save_workspace", { workspace: next });
    } catch (err) {
      showToast(`保存失败：${String(err)}`);
    }
  };

  const updateTab = (tabId: string, updater: (t: OpenTab) => OpenTab) => {
    setTabs((prev) => prev.map((t) => (t.tabId === tabId ? updater(t) : t)));
  };

  const handleSelectRequest = (id: string) => {
    if (!workspace) return;
    const existingTab = tabs.find((t) => t.requestId === id);
    if (existingTab) {
      setActiveTabId(existingTab.tabId);
      return;
    }
    const found = workspace.requests.find((r) => r.id === id);
    if (!found) return;
    const tabId = uid();
    setTabs((prev) => [
      ...prev,
      {
        tabId,
        requestId: found.id,
        draft: JSON.parse(JSON.stringify(found)),
        dirty: false,
        response: null,
        error: null,
        testResults: [],
      },
    ]);
    setActiveTabId(tabId);
  };

  const handleCloseTab = (tabId: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.tabId === tabId);
      const next = prev.filter((t) => t.tabId !== tabId);
      if (activeTabId === tabId) {
        if (next.length === 0) {
          setActiveTabId(null);
        } else {
          const fallback = next[Math.max(0, idx - 1)];
          setActiveTabId(fallback.tabId);
        }
      }
      return next;
    });
  };

  const handleSaveCurrent = async () => {
    if (!workspace || !activeTab) return;
    const draft = activeTab.draft;
    const exists = workspace.requests.some((r) => r.id === draft.id);
    const nextRequests = exists
      ? workspace.requests.map((r) => (r.id === draft.id ? draft : r))
      : [...workspace.requests, draft];
    await persistWorkspace({ ...workspace, requests: nextRequests });
    updateTab(activeTab.tabId, (t) => ({
      ...t,
      requestId: draft.id,
      dirty: false,
    }));
    showToast("接口已保存");
  };

  const handleSend = async () => {
    if (!workspace || !activeTab) return;
    const targetTabId = activeTab.tabId;
    const req = activeTab.draft;
    const folderAuth =
      workspace.folders.find((f) => f.id === req.folderId)?.auth ?? null;

    setSendingTabId(targetTabId);
    updateTab(targetTabId, (t) => ({ ...t, error: null }));

    try {
      const res = await invoke<HttpResponseOutput>("send_request", {
        request: req,
        environment: activeEnv ?? null,
        folderAuth,
      });
      const testResults = evaluateTests(req.tests || [], res);
      updateTab(targetTabId, (t) => ({
        ...t,
        response: res,
        error: null,
        testResults,
      }));

      // Save snapshot (avoid huge base64 strings in history)
      const snapshot: HttpResponseOutput = {
        ...res,
        body: res.body.length > 50_000 ? res.body.slice(0, 50_000) : res.body,
        bodyBase64:
          res.bodyBase64 && res.bodyBase64.length <= 200_000
            ? res.bodyBase64
            : null,
      };
      const entry: HistoryItem = {
        id: uid(),
        request: JSON.parse(JSON.stringify(req)),
        status: res.status,
        durationMs: res.durationMs,
        sentAt: new Date().toISOString(),
        response: snapshot,
      };
      const nextHistory = [entry, ...workspace.history].slice(0, 50);
      await persistWorkspace({ ...workspace, history: nextHistory });
    } catch (err) {
      updateTab(targetTabId, (t) => ({
        ...t,
        response: null,
        testResults: [],
        error: String(err),
      }));
    } finally {
      setSendingTabId(null);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSaveCurrent();
      } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        if (!sendingTabId) handleSend();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "w") {
        if (activeTabId) {
          e.preventDefault();
          handleCloseTab(activeTabId);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const handleStartVerticalResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = mainRef.current;
    if (!container) return;
    const onMove = (ev: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const pct = ((ev.clientY - rect.top) / rect.height) * 100;
      const clamped = Math.max(20, Math.min(80, pct));
      setSplitRatio(clamped);
      localStorage.setItem("myapi.splitRatio", String(Math.round(clamped)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleStartSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(200, Math.min(480, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
      localStorage.setItem("myapi.sidebarWidth", String(Math.round(next)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleCreateFolder = async (name: string) => {
    if (!workspace) return;
    const folder: Folder = {
      id: uid(),
      name,
      createdAt: new Date().toISOString(),
      auth: null,
    };
    await persistWorkspace({
      ...workspace,
      folders: [...workspace.folders, folder],
    });
  };

  const handleRenameFolder = async (id: string, name: string) => {
    if (!workspace) return;
    await persistWorkspace({
      ...workspace,
      folders: workspace.folders.map((f) => (f.id === id ? { ...f, name } : f)),
    });
  };

  const handleDeleteFolder = async (id: string) => {
    if (!workspace) return;
    const nextFolders = workspace.folders.filter((f) => f.id !== id);
    const nextRequests = workspace.requests.filter((r) => r.folderId !== id);
    await persistWorkspace({
      ...workspace,
      folders: nextFolders,
      requests: nextRequests,
    });
    setTabs((prev) => prev.filter((t) => t.draft.folderId !== id));
  };

  const handleCreateRequest = async (folderId?: string) => {
    if (!workspace) return;
    const targetFolderId = folderId || workspace.folders[0]?.id;
    if (!targetFolderId) {
      showToast("请先创建一个分组");
      return;
    }
    const req = createNewRequest(targetFolderId, "新建接口", workspace.settings);
    await persistWorkspace({
      ...workspace,
      requests: [...workspace.requests, req],
    });
    const tabId = uid();
    setTabs((prev) => [
      ...prev,
      {
        tabId,
        requestId: req.id,
        draft: JSON.parse(JSON.stringify(req)),
        dirty: false,
        response: null,
        error: null,
        testResults: [],
      },
    ]);
    setActiveTabId(tabId);
  };

  const handleDuplicateRequest = async (id: string) => {
    if (!workspace) return;
    const orig = workspace.requests.find((r) => r.id === id);
    if (!orig) return;
    const copy: ApiRequest = {
      ...JSON.parse(JSON.stringify(orig)),
      id: uid(),
      name: `${orig.name} (副本)`,
      updatedAt: new Date().toISOString(),
    };
    await persistWorkspace({
      ...workspace,
      requests: [...workspace.requests, copy],
    });
    handleSelectRequest(copy.id);
    showToast("已复制接口");
  };

  const handleDeleteRequest = async (id: string) => {
    if (!workspace) return;
    const nextRequests = workspace.requests.filter((r) => r.id !== id);
    await persistWorkspace({ ...workspace, requests: nextRequests });
    setTabs((prev) => {
      const next = prev.filter((t) => t.requestId !== id);
      if (activeTabId && !next.some((t) => t.tabId === activeTabId)) {
        setActiveTabId(next[0]?.tabId ?? null);
      }
      return next;
    });
  };

  const handleExport = async () => {
    if (!workspace) return;
    try {
      const path = await save({
        defaultPath: `myapi-backup-${new Date().toISOString().slice(0, 10)}.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!path) return;
      await invoke("export_workspace_to_file", { path, workspace });
      showToast("已导出 JSON 备份");
    } catch (err) {
      showToast(`导出失败：${String(err)}`);
    }
  };

  const handleImportJson = async () => {
    if (!workspace) return;
    try {
      const path = await open({
        multiple: false,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!path || typeof path !== "string") return;
      const imported = normalizeWorkspace(
        await invoke<Workspace>("import_workspace_from_file", { path })
      );
      const existingFolderIds = new Set(workspace.folders.map((f) => f.id));
      const existingReqIds = new Set(workspace.requests.map((r) => r.id));
      const existingEnvIds = new Set(workspace.environments.map((e) => e.id));
      const addedCount = imported.requests.filter(
        (r) => !existingReqIds.has(r.id)
      ).length;

      const merged: Workspace = {
        ...workspace,
        environments: [
          ...workspace.environments,
          ...imported.environments.filter((e) => !existingEnvIds.has(e.id)),
        ],
        folders: [
          ...workspace.folders,
          ...imported.folders.filter((f) => !existingFolderIds.has(f.id)),
        ],
        requests: [
          ...workspace.requests,
          ...imported.requests.filter((r) => !existingReqIds.has(r.id)),
        ],
      };
      await persistWorkspace(merged);
      showToast(`导入完成：新增 ${addedCount} 个接口`);
    } catch (err) {
      showToast(`导入失败：${String(err)}`);
    }
  };

  if (!workspace) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-xs text-slate-400">
        正在加载 MyAPI...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Toolbar */}
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 px-3">
        <div className="flex items-center gap-2">
          <svg
            width="24"
            height="24"
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="shrink-0 drop-shadow-sm"
            aria-label="MyAPI"
          >
            <defs>
              <linearGradient id="myapiGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#6366F1" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" rx="15" fill="url(#myapiGrad)" />
            <path d="M22 22L13 32L22 42" stroke="#FFFFFF" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M42 22L51 32L42 42" stroke="#FFFFFF" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M35.5 18L28.5 46" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          </svg>
          <span className="text-sm font-semibold tracking-tight text-slate-100">
            MyAPI
          </span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
            v0.2.1
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Env switcher */}
          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2 py-1">
            <Globe className="h-3.5 w-3.5 text-emerald-400" />
            <select
              value={workspace.activeEnvId || ""}
              onChange={(e) =>
                persistWorkspace({
                  ...workspace,
                  activeEnvId: e.target.value || null,
                })
              }
              className="bg-transparent text-xs text-slate-200 outline-none"
            >
              <option value="" className="bg-slate-900">
                无环境
              </option>
              {workspace.environments.map((env) => (
                <option key={env.id} value={env.id} className="bg-slate-900">
                  {env.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => setShowEnvModal(true)}
              className="ml-1 rounded px-1.5 py-0.5 text-[10px] text-sky-400 hover:bg-slate-800"
            >
              管理
            </button>
          </div>

          <button
            onClick={() => setShowCurlModal(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 hover:border-sky-500/60 hover:text-sky-300"
          >
            <Terminal className="h-3.5 w-3.5" />
            导入 cURL
          </button>

          <button
            onClick={handleImportJson}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 hover:border-slate-700 hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" />
            导入
          </button>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 hover:border-slate-700 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            导出
          </button>

          <button
            onClick={() => setShowSettingsModal(true)}
            title="全局设置与主题"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-800 bg-slate-950 text-slate-300 hover:border-sky-500/60 hover:text-sky-400"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main body */}
      <div className="flex flex-1 min-h-0">
        <Sidebar
          width={sidebarWidth}
          folders={workspace.folders}
          requests={workspace.requests}
          history={workspace.history}
          selectedId={activeTab?.requestId ?? null}
          onSelectRequest={handleSelectRequest}
          onCreateFolder={handleCreateFolder}
          onRenameFolder={handleRenameFolder}
          onDeleteFolder={handleDeleteFolder}
          onEditFolderAuth={(folder) => {
            setEditingFolderAuth(folder);
            setFolderAuthDraft(
              folder.auth ? { ...folder.auth } : createEmptyAuth("none")
            );
          }}
          onCreateRequest={handleCreateRequest}
          onDuplicateRequest={handleDuplicateRequest}
          onDeleteRequest={handleDeleteRequest}
          onOpenHistory={(item) => {
            const tabId = uid();
            const restoredResponse = item.response ?? null;
            const testResults = restoredResponse
              ? evaluateTests(item.request.tests || [], restoredResponse)
              : [];
            setTabs((prev) => [
              ...prev,
              {
                tabId,
                requestId: null,
                draft: JSON.parse(JSON.stringify(item.request)),
                dirty: true,
                response: restoredResponse,
                error: null,
                testResults,
              },
            ]);
            setActiveTabId(tabId);
          }}
          onClearHistory={() => persistWorkspace({ ...workspace, history: [] })}
        />

        {/* Horizontal drag handle for Sidebar */}
        <div
          onMouseDown={handleStartSidebarResize}
          title="拖动调整侧边栏宽度"
          className="w-1 shrink-0 cursor-col-resize bg-transparent transition hover:bg-sky-500/60"
        />

        <main className="flex flex-1 min-w-0 flex-col">
          {/* Multi-Tab Bar with pinned controls & overflow menu */}
          <div className="flex h-9 shrink-0 items-center border-b border-slate-800 bg-slate-900/60">
            <div
              ref={tabStripRef}
              onWheel={(e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
              className="no-scrollbar flex h-full flex-1 items-end gap-0.5 overflow-x-auto px-1.5"
            >
              {tabs.map((t) => {
                const active = t.tabId === activeTabId;
                return (
                  <div
                    key={t.tabId}
                    data-tab-id={t.tabId}
                    onClick={() => setActiveTabId(t.tabId)}
                    title={`${t.draft.method} ${t.draft.name || t.draft.url}`}
                    className={`group flex h-8 max-w-[190px] min-w-[110px] shrink-0 cursor-pointer items-center gap-1.5 rounded-t-md border px-2.5 text-xs transition ${
                      active
                        ? "border-slate-800 border-b-slate-950 bg-slate-950 font-medium text-slate-100"
                        : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                    }`}
                  >
                    <span
                      className={`shrink-0 font-mono text-[10px] font-bold ${METHOD_COLOR[t.draft.method]}`}
                    >
                      {t.draft.method}
                    </span>
                    <span className="flex-1 truncate">
                      {t.draft.name || "未命名"}
                    </span>
                    {t.dirty && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCloseTab(t.tabId);
                      }}
                      className="shrink-0 rounded p-0.5 text-slate-500 opacity-60 hover:bg-slate-800 hover:text-slate-100 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Pinned right controls: New Tab + Overflow List */}
            <div className="relative flex h-full shrink-0 items-center gap-0.5 border-l border-slate-800 bg-slate-900/60 px-1.5" ref={tabMenuRef}>
              <button
                onClick={() => handleCreateRequest()}
                title="新建标签页接口"
                className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setShowTabMenu((v) => !v)}
                title={`全部标签页 (${tabs.length})`}
                className="inline-flex h-6 items-center gap-0.5 rounded px-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                {tabs.length > 0 && (
                  <span className="font-mono text-[10px]">{tabs.length}</span>
                )}
                <ChevronDown className="h-3 w-3" />
              </button>

              {showTabMenu && (
                <div className="absolute right-1.5 top-full z-40 mt-1 w-64 overflow-hidden rounded-lg border border-slate-800 bg-slate-900 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[11px] text-slate-400">
                    <span>已打开标签 ({tabs.length})</span>
                    <div className="flex items-center gap-2">
                      {tabs.length > 1 && activeTabId && (
                        <button
                          onClick={() => {
                            setTabs((prev) =>
                              prev.filter((t) => t.tabId === activeTabId)
                            );
                            setShowTabMenu(false);
                          }}
                          className="text-sky-400 hover:underline"
                        >
                          关闭其他
                        </button>
                      )}
                      {tabs.length > 0 && (
                        <button
                          onClick={() => {
                            setTabs([]);
                            setActiveTabId(null);
                            setShowTabMenu(false);
                          }}
                          className="text-rose-400 hover:underline"
                        >
                          关闭全部
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-72 overflow-y-auto p-1">
                    {tabs.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-slate-500">
                        暂无打开的标签页
                      </div>
                    ) : (
                      tabs.map((t) => (
                        <div
                          key={t.tabId}
                          onClick={() => {
                            setActiveTabId(t.tabId);
                            setShowTabMenu(false);
                          }}
                          className={`group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs ${
                            t.tabId === activeTabId
                              ? "bg-sky-500/15 text-sky-400"
                              : "text-slate-200 hover:bg-slate-800"
                          }`}
                        >
                          <span
                            className={`w-10 shrink-0 font-mono text-[10px] font-bold ${METHOD_COLOR[t.draft.method]}`}
                          >
                            {t.draft.method}
                          </span>
                          <span className="flex-1 truncate">
                            {t.draft.name || "未命名"}
                          </span>
                          {t.dirty && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCloseTab(t.tabId);
                            }}
                            className="rounded p-0.5 text-slate-500 hover:bg-slate-700 hover:text-slate-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {activeTab ? (
            <div ref={mainRef} className="flex flex-1 min-h-0 flex-col">
              <RequestEditor
                request={activeTab.draft}
                activeEnv={activeEnv}
                folderAuth={activeFolderAuth}
                dirty={activeTab.dirty}
                sending={sendingTabId === activeTab.tabId}
                heightPct={splitRatio}
                onChange={(next) =>
                  updateTab(activeTab.tabId, (t) => ({
                    ...t,
                    draft: next,
                    dirty: true,
                  }))
                }
                onSave={handleSaveCurrent}
                onSend={handleSend}
                onOpenSnippet={() => setShowSnippetModal(true)}
              />

              {/* Vertical drag handle */}
              <div
                onMouseDown={handleStartVerticalResize}
                onDoubleClick={() => {
                  setSplitRatio(50);
                  localStorage.setItem("myapi.splitRatio", "50");
                }}
                title="上下拖动调整区域大小（双击重置 50/50）"
                className="group flex h-1.5 shrink-0 cursor-row-resize items-center justify-center border-y border-slate-800 bg-slate-900/60 transition hover:bg-sky-500/40"
              >
                <div className="h-0.5 w-10 rounded-full bg-slate-700 group-hover:bg-sky-400" />
              </div>

              <ResponseViewer
                response={activeTab.response}
                error={activeTab.error}
                loading={sendingTabId === activeTab.tabId}
                testResults={activeTab.testResults}
                onToast={showToast}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-xs text-slate-500">
              <div>选择左侧接口，或新建/导入一个接口开始调试</div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleCreateRequest()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-white hover:bg-sky-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新建接口
                </button>
                <button
                  onClick={() => setShowCurlModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-slate-300 hover:border-sky-500 hover:text-sky-300"
                >
                  <Terminal className="h-3.5 w-3.5" />
                  从 cURL 导入
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {showEnvModal && (
        <EnvModal
          environments={workspace.environments}
          activeEnvId={workspace.activeEnvId}
          onClose={() => setShowEnvModal(false)}
          onSave={(environments, activeEnvId) => {
            persistWorkspace({ ...workspace, environments, activeEnvId });
            showToast("环境变量已保存");
          }}
        />
      )}

      {showCurlModal && (
        <CurlImportModal
          folders={workspace.folders}
          onClose={() => setShowCurlModal(false)}
          onImport={async (req) => {
            await persistWorkspace({
              ...workspace,
              requests: [...workspace.requests, req],
            });
            const tabId = uid();
            setTabs((prev) => [
              ...prev,
              {
                tabId,
                requestId: req.id,
                draft: req,
                dirty: false,
                response: null,
                error: null,
                testResults: [],
              },
            ]);
            setActiveTabId(tabId);
            showToast("已从 cURL 导入");
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          settings={workspace.settings}
          onClose={() => setShowSettingsModal(false)}
          onSave={(settings) => {
            persistWorkspace({ ...workspace, settings });
            applyTheme(settings);
            showToast("全局设置已保存");
          }}
        />
      )}

      {showSnippetModal && activeTab && (
        <CodeSnippetModal
          request={activeTab.draft}
          activeEnv={activeEnv}
          folderAuth={activeFolderAuth}
          onClose={() => setShowSnippetModal(false)}
        />
      )}

      {editingFolderAuth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-100">
                分组 Auth：{editingFolderAuth.name}
              </h2>
              <button
                onClick={() => setEditingFolderAuth(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4">
              <AuthEditor
                auth={folderAuthDraft}
                allowInherit={false}
                onChange={setFolderAuthDraft}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-800 px-4 py-3">
              <button
                onClick={() => setEditingFolderAuth(null)}
                className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                取消
              </button>
              <button
                onClick={() => {
                  persistWorkspace({
                    ...workspace,
                    folders: workspace.folders.map((f) =>
                      f.id === editingFolderAuth.id
                        ? { ...f, auth: folderAuthDraft }
                        : f
                    ),
                  });
                  setEditingFolderAuth(null);
                  showToast("分组 Auth 已保存");
                }}
                className="rounded-md bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-100 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
