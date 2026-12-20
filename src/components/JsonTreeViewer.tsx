import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

interface Props {
  value: unknown;
  search?: string;
  expandSignal?: { mode: "expand" | "collapse"; seq: number } | null;
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const regex = new RegExp(
    `(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
    "gi"
  );
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded bg-amber-400/35 px-0.5 text-amber-100"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

interface NodeProps {
  name?: string;
  value: unknown;
  depth: number;
  isLast: boolean;
  search: string;
  expandSignal?: { mode: "expand" | "collapse"; seq: number } | null;
}

const JsonNode: React.FC<NodeProps> = ({
  name,
  value,
  depth,
  isLast,
  search,
  expandSignal,
}) => {
  const isObject = value !== null && typeof value === "object";
  const isArray = Array.isArray(value);
  const [collapsed, setCollapsed] = useState(depth >= 3);
  const [lastSeq, setLastSeq] = useState<number>(expandSignal?.seq ?? 0);

  if (expandSignal && expandSignal.seq !== lastSeq) {
    setLastSeq(expandSignal.seq);
    setCollapsed(expandSignal.mode === "collapse" && depth >= 1);
  }

  const query = search.trim().toLowerCase();
  const forceOpen = useMemo(() => {
    if (!query || !isObject) return false;
    try {
      return JSON.stringify(value).toLowerCase().includes(query);
    } catch {
      return false;
    }
  }, [query, isObject, value]);

  const effectiveCollapsed = collapsed && !forceOpen;
  const comma = isLast ? "" : ",";

  const keyEl =
    name !== undefined ? (
      <>
        <span className="json-key">
          "<HighlightText text={name} query={search} />"
        </span>
        <span className="text-slate-400">: </span>
      </>
    ) : null;

  if (!isObject) {
    let valEl: React.ReactNode;
    if (typeof value === "string") {
      valEl = (
        <span className="json-string">
          "<HighlightText text={value} query={search} />"
        </span>
      );
    } else if (typeof value === "number") {
      valEl = (
        <span className="json-number">
          <HighlightText text={String(value)} query={search} />
        </span>
      );
    } else if (typeof value === "boolean") {
      valEl = (
        <span className="json-boolean">
          <HighlightText text={String(value)} query={search} />
        </span>
      );
    } else {
      valEl = <span className="json-null">null</span>;
    }

    return (
      <div
        className="leading-relaxed hover:bg-slate-800/30"
        style={{ paddingLeft: depth * 16 + 16 }}
      >
        {keyEl}
        {valEl}
        <span className="text-slate-500">{comma}</span>
      </div>
    );
  }

  const entries = isArray
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);
  const openChar = isArray ? "[" : "{";
  const closeChar = isArray ? "]" : "}";

  if (entries.length === 0) {
    return (
      <div
        className="leading-relaxed hover:bg-slate-800/30"
        style={{ paddingLeft: depth * 16 + 16 }}
      >
        {keyEl}
        <span className="text-slate-400">
          {openChar}
          {closeChar}
        </span>
        <span className="text-slate-500">{comma}</span>
      </div>
    );
  }

  return (
    <div>
      <div
        className="flex cursor-pointer items-start leading-relaxed hover:bg-slate-800/40"
        style={{ paddingLeft: depth * 16 }}
        onClick={() => setCollapsed((c) => !c)}
      >
        <span className="mr-0.5 mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center text-slate-500 hover:text-slate-200">
          {effectiveCollapsed ? (
            <ChevronRight className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
        </span>
        <span className="break-all">
          {keyEl}
          <span className="text-slate-400">{openChar}</span>
          {effectiveCollapsed && (
            <>
              <span className="mx-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                {entries.length} {isArray ? "items" : "keys"}
              </span>
              <span className="text-slate-400">{closeChar}</span>
              <span className="text-slate-500">{comma}</span>
            </>
          )}
        </span>
      </div>

      {!effectiveCollapsed && (
        <>
          {entries.map(([k, v], idx) => (
            <JsonNode
              key={k}
              name={isArray ? undefined : k}
              value={v}
              depth={depth + 1}
              isLast={idx === entries.length - 1}
              search={search}
              expandSignal={expandSignal}
            />
          ))}
          <div
            className="leading-relaxed text-slate-400"
            style={{ paddingLeft: depth * 16 + 16 }}
          >
            {closeChar}
            <span className="text-slate-500">{comma}</span>
          </div>
        </>
      )}
    </div>
  );
};

export const JsonTreeViewer: React.FC<Props> = ({
  value,
  search = "",
  expandSignal,
}) => {
  return (
    <div className="code-font select-text font-mono">
      <JsonNode
        value={value}
        depth={0}
        isLast
        search={search}
        expandSignal={expandSignal}
      />
    </div>
  );
};
