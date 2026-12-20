import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { Download, Globe, Terminal, Upload } from "lucide-react";
import {
  ApiRequest,
  createNewRequest,
  Environment,
  Folder,
  HistoryItem,
  HttpResponseOutput,
  uid,
  Workspace,
} from "./types";
import { CurlImportModal } from "./components/CurlImportModal";
import { EnvModal } from "./components/EnvModal";
import { RequestEditor } from "./components/RequestEditor";
import { ResponseViewer } from "./components/ResponseViewer";
import { Sidebar } from "./components/Sidebar";

export function App() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ApiRequest | null>(null);
  const [dirty, setDirty] = useState(false);

  const [response, setResponse] = useState<HttpResponseOutput | null>(null);
  const [reqError, setReqError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const [showEnvModal, setShowEnvModal] = useState(false);
  const [showCurlModal, setShowCurlModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  useEffect(() => {
    invoke<Workspace>("load_workspace")
      .then((ws) => {
        setWorkspace(ws);
        if (ws.requests.length > 0) {
          setSelectedId(ws.requests[0].id);
          setDraft(ws.requests[0]);
        }
      })
      .catch((e) => showToast(`加载数据失败: ${e}`));
  }, []);

  const persistWorkspace = async (next: Workspace) => {
    setWorkspace(next);
    try {
      await invoke("save_workspace", { workspace: next });
    } catch (e) {
      showToast(`保存失败: ${e}`);
    }
  };

  const activeEnv: Environment | undefined = workspace?.environments.find(
    (e) => e.id === workspace.activeEnvId
  );

  const handleSelectRequest = (id: string) => {
    if (!workspace) return;
    const found = workspace.requests.find((r) => r.id === id);
    if (!found) return;
    setSelectedId(id);
    setDraft(found);
    setDirty(false);
    setResponse(null);
    setReqError(null);
  };

  const handleSaveCurrent = async () => {
    if (!workspace || !draft) return;
    const exists = workspace.requests.some((r) => r.id === draft.id);
    const nextRequests = exists
      ? workspace.requests.map((r) => (r.id === draft.id ? draft : r))
      : [...workspace.requests, draft];
    await persistWorkspace({ ...workspace, requests: nextRequests });
    setDirty(false);
    showToast("已保存");
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSaveCurrent();
      } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        if (draft && !sending) handleSend();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleSend = async () => {
    if (!workspace || !draft) return;
    setSending(true);
    setReqError(null);
    try {
      const resp = await invoke<HttpResponseOutput>("send_request", {
        request: draft,
        environment: activeEnv || null,
      });
      setResponse(resp);

      const historyItem: HistoryItem = {
        id: uid(),
        request: JSON.parse(JSON.stringify(draft)),
        status: resp.status,
        durationMs: resp.durationMs,
        sentAt: new Date().toISOString(),
      };
      const nextHistory = [historyItem, ...workspace.history].slice(0, 50);
      await persistWorkspace({ ...workspace, history: nextHistory });
    } catch (e) {
      setResponse(null);
      setReqError(String(e));
    } finally {
      setSending(false);
    }
  };

  const handleCreateFolder = async (name: string) => {
    if (!workspace) return;
    const folder: Folder = {
      id: uid(),
      name,
      createdAt: new Date().toISOString(),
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
    if (draft && draft.folderId === id) {
      const nextSel = nextRequests[0] || null;
      setSelectedId(nextSel?.id || null);
      setDraft(nextSel);
      setDirty(false);
    }
  };

  const handleCreateRequest = async (folderId: string) => {
    if (!workspace) return;
    const req = createNewRequest(folderId);
    await persistWorkspace({
      ...workspace,
      requests: [...workspace.requests, req],
    });
    setSelectedId(req.id);
    setDraft(req);
    setDirty(false);
    setResponse(null);
    setReqError(null);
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
    setSelectedId(copy.id);
    setDraft(copy);
    setDirty(false);
  };

  const handleDeleteRequest = async (id: string) => {
    if (!workspace) return;
    const nextRequests = workspace.requests.filter((r) => r.id !== id);
    await persistWorkspace({ ...workspace, requests: nextRequests });
    if (selectedId === id) {
      const nextSel = nextRequests[0] || null;
      setSelectedId(nextSel?.id || null);
      setDraft(nextSel);
      setDirty(false);
      setResponse(null);
    }
  };

  const handleExport = async () => {
    if (!workspace) return;
    try {
      const path = await save({
        defaultPath: "myapi-export.json",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!path) return;
      await invoke("export_workspace_to_file", { path, workspace });
      showToast("导出成功");
    } catch (e) {
      showToast(`导出失败: ${e}`);
    }
  };

  const handleImportJson = async () => {
    if (!workspace) return;
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!selected || Array.isArray(selected)) return;
      const imported = await invoke<Workspace>("import_workspace_from_file", {
        path: selected,
      });

      const existingFolderIds = new Set(workspace.folders.map((f) => f.id));
      const existingReqIds = new Set(workspace.requests.map((r) => r.id));
      const existingEnvIds = new Set(workspace.environments.map((e) => e.id));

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
      showToast(
        `导入完成：新增 ${imported.requests.filter((r) => !existingReqIds.has(r.id)).length} 个接口`
      );
    } catch (e) {
      showToast(`导入失败: ${e}`);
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
      {/* Top toolbar */}
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 px-3">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-600 text-[11px] font-bold text-white">
            M
          </div>
          <span className="text-sm font-semibold tracking-tight">MyAPI</span>
        </div>

        <div className="flex items-center gap-2">
          {/* Env selector */}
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
            导入 JSON
          </button>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 hover:border-slate-700 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            导出 JSON
          </button>
        </div>
      </header>

      {/* Main body */}
      <div className="flex flex-1 min-h-0">
        <Sidebar
          folders={workspace.folders}
          requests={workspace.requests}
          history={workspace.history}
          selectedId={selectedId}
          onSelectRequest={handleSelectRequest}
          onCreateFolder={handleCreateFolder}
          onRenameFolder={handleRenameFolder}
          onDeleteFolder={handleDeleteFolder}
          onCreateRequest={handleCreateRequest}
          onDuplicateRequest={handleDuplicateRequest}
          onDeleteRequest={handleDeleteRequest}
          onOpenHistory={(item) => {
            setSelectedId(null);
            setDraft(JSON.parse(JSON.stringify(item.request)));
            setDirty(true);
            setResponse(null);
            setReqError(null);
          }}
          onClearHistory={() => persistWorkspace({ ...workspace, history: [] })}
        />

        <main className="flex flex-1 min-w-0 flex-col">
          {draft ? (
            <>
              <RequestEditor
                request={draft}
                activeEnv={activeEnv}
                dirty={dirty}
                sending={sending}
                onChange={(next) => {
                  setDraft(next);
                  setDirty(true);
                }}
                onSave={handleSaveCurrent}
                onSend={handleSend}
              />
              <ResponseViewer
                response={response}
                error={reqError}
                loading={sending}
              />
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-xs text-slate-500">
              <div>选择左侧接口，或新建/导入一个接口开始调试</div>
              <button
                onClick={() => setShowCurlModal(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-slate-300 hover:border-sky-500 hover:text-sky-300"
              >
                <Terminal className="h-3.5 w-3.5" />
                从 cURL 导入
              </button>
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
            setSelectedId(req.id);
            setDraft(req);
            setDirty(false);
            showToast("已从 cURL 导入");
          }}
        />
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
