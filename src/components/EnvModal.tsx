import React, { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { createEmptyKV, Environment, uid } from "../types";
import { KeyValueTable } from "./KeyValueTable";

interface Props {
  environments: Environment[];
  activeEnvId: string | null;
  onClose: () => void;
  onSave: (environments: Environment[], activeEnvId: string | null) => void;
}

export const EnvModal: React.FC<Props> = ({
  environments: initialEnvs,
  activeEnvId: initialActive,
  onClose,
  onSave,
}) => {
  const [envs, setEnvs] = useState<Environment[]>(
    JSON.parse(JSON.stringify(initialEnvs))
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    initialActive || initialEnvs[0]?.id || null
  );

  const selected = envs.find((e) => e.id === selectedId) || null;

  const addEnv = () => {
    const next: Environment = {
      id: uid(),
      name: `环境 ${envs.length + 1}`,
      variables: [createEmptyKV()],
    };
    setEnvs([...envs, next]);
    setSelectedId(next.id);
  };

  const deleteEnv = (id: string) => {
    const next = envs.filter((e) => e.id !== id);
    setEnvs(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id || null);
    }
  };

  const updateSelected = (patch: Partial<Environment>) => {
    if (!selected) return;
    setEnvs(envs.map((e) => (e.id === selected.id ? { ...e, ...patch } : e)));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex h-[460px] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">环境变量管理</h2>
            <p className="text-[11px] text-slate-400">
              在 URL、Params、Headers、Auth、Body 中使用 {"{{变量名}}"} 引用
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="flex w-48 flex-col border-r border-slate-800 bg-slate-950/50 p-2">
            <div className="flex-1 space-y-1 overflow-y-auto">
              {envs.map((env) => (
                <div
                  key={env.id}
                  onClick={() => setSelectedId(env.id)}
                  className={`group flex cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-xs ${
                    selectedId === env.id
                      ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <span className="truncate">{env.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteEnv(env.id);
                    }}
                    className="opacity-0 text-slate-500 hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={addEnv}
              className="mt-2 inline-flex items-center justify-center gap-1 rounded-md border border-dashed border-slate-700 py-1.5 text-xs text-slate-400 hover:border-sky-500 hover:text-sky-400"
            >
              <Plus className="h-3.5 w-3.5" />
              新建环境
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {selected ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    环境名称
                  </label>
                  <input
                    type="text"
                    value={selected.name}
                    onChange={(e) => updateSelected({ name: e.target.value })}
                    className="w-64 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
                  />
                </div>
                <KeyValueTable
                  items={selected.variables}
                  onChange={(variables) => updateSelected({ variables })}
                  keyPlaceholder="变量名（如 baseUrl）"
                  valuePlaceholder="变量值（如 https://api.example.com）"
                />
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                请先在左侧新建一个环境
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-4 py-2.5">
          <button
            onClick={onClose}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            取消
          </button>
          <button
            onClick={() => {
              const nextActive = envs.some((e) => e.id === initialActive)
                ? initialActive
                : envs[0]?.id || null;
              onSave(envs, nextActive);
              onClose();
            }}
            className="rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
          >
            保存环境变量
          </button>
        </div>
      </div>
    </div>
  );
};
