import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { createEmptyKV, KeyValue } from "../types";

interface Props {
  items: KeyValue[];
  onChange: (next: KeyValue[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
}

export const KeyValueTable: React.FC<Props> = ({
  items,
  onChange,
  keyPlaceholder = "Key",
  valuePlaceholder = "Value",
}) => {
  const update = (id: string, patch: Partial<KeyValue>) => {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const remove = (id: string) => {
    onChange(items.filter((item) => item.id !== id));
  };

  const add = () => {
    onChange([...items, createEmptyKV()]);
  };

  return (
    <div className="space-y-1.5">
      {items.length > 0 && (
        <div className="grid grid-cols-[28px_1fr_1fr_32px] gap-2 px-1 text-[11px] font-medium tracking-wider text-slate-500">
          <div />
          <div className="truncate whitespace-nowrap">{keyPlaceholder}</div>
          <div className="truncate whitespace-nowrap">{valuePlaceholder}</div>
          <div />
        </div>
      )}

      {items.map((item) => (
        <div
          key={item.id}
          className="grid grid-cols-[28px_1fr_1fr_32px] items-center gap-2"
        >
          <div className="flex justify-center">
            <input
              type="checkbox"
              checked={item.enabled}
              onChange={(e) => update(item.id, { enabled: e.target.checked })}
              className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-900 accent-sky-500"
            />
          </div>
          <input
            type="text"
            value={item.key}
            placeholder={keyPlaceholder}
            onChange={(e) => update(item.id, { key: e.target.value })}
            className={`rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-sky-500 ${
              item.enabled ? "text-slate-100" : "text-slate-500 line-through"
            }`}
          />
          <input
            type="text"
            value={item.value}
            placeholder={valuePlaceholder}
            onChange={(e) => update(item.id, { value: e.target.value })}
            className={`rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-sky-500 ${
              item.enabled ? "text-slate-100" : "text-slate-500 line-through"
            }`}
          />
          <button
            type="button"
            onClick={() => remove(item.id)}
            title="删除"
            className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-800 hover:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={add}
        className="mt-1 inline-flex items-center gap-1 rounded-md border border-dashed border-slate-700 px-2.5 py-1 text-xs text-slate-400 transition hover:border-sky-500/60 hover:text-sky-400"
      >
        <Plus className="h-3.5 w-3.5" />
        添加一行
      </button>
    </div>
  );
};
