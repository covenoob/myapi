import {
  ApiRequest,
  Environment,
  HTTP_METHODS,
  HttpMethod,
  KeyValue,
  uid,
} from "../types";

function tokenize(cmd: string): string[] {
  const normalized = cmd.replace(/\\\r?\n/g, " ").trim();
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (quote) {
      if (ch === "\\" && quote === '"' && i + 1 < normalized.length) {
        current += normalized[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
    } else if (ch === "\\" && i + 1 < normalized.length) {
      current += normalized[++i];
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

export function parseCurl(input: string, folderId: string): ApiRequest {
  const tokens = tokenize(input);
  if (tokens.length === 0) {
    throw new Error("cURL 命令不能为空");
  }

  let idx = tokens[0].toLowerCase() === "curl" ? 1 : 0;
  let method: HttpMethod | null = null;
  let url = "";
  const headers: KeyValue[] = [];
  const dataParts: string[] = [];
  let ignoreSsl = false;
  let auth = {
    type: "none" as "none" | "bearer" | "basic",
    token: "",
    username: "",
    password: "",
    apiKey: "",
    apiValue: "",
    addTo: "header" as "header" | "query",
  };

  for (; idx < tokens.length; idx++) {
    const t = tokens[idx];
    if (t === "-X" || t === "--request") {
      const m = (tokens[++idx] || "GET").toUpperCase();
      if (HTTP_METHODS.includes(m as HttpMethod)) method = m as HttpMethod;
    } else if (t === "-H" || t === "--header") {
      const raw = tokens[++idx] || "";
      const colon = raw.indexOf(":");
      if (colon > 0) {
        const key = raw.slice(0, colon).trim();
        const value = raw.slice(colon + 1).trim();
        if (key.toLowerCase() === "authorization" && value.toLowerCase().startsWith("bearer ")) {
          auth = {
            type: "bearer",
            token: value.slice(7).trim(),
            username: "",
            password: "",
            apiKey: "",
            apiValue: "",
            addTo: "header",
          };
        } else {
          headers.push({ id: uid(), key, value, enabled: true });
        }
      }
    } else if (
      t === "-d" ||
      t === "--data" ||
      t === "--data-raw" ||
      t === "--data-binary" ||
      t === "--data-urlencode"
    ) {
      if (tokens[idx + 1] !== undefined) {
        dataParts.push(tokens[++idx]);
      }
    } else if (t === "-u" || t === "--user") {
      const raw = tokens[++idx] || "";
      const colon = raw.indexOf(":");
      auth = {
        type: "basic",
        token: "",
        username: colon >= 0 ? raw.slice(0, colon) : raw,
        password: colon >= 0 ? raw.slice(colon + 1) : "",
        apiKey: "",
        apiValue: "",
        addTo: "header",
      };
    } else if (t === "-k" || t === "--insecure") {
      ignoreSsl = true;
    } else if (t === "--url") {
      url = tokens[++idx] || "";
    } else if (t === "--compressed" || t === "-L" || t === "--location" || t === "-s" || t === "--silent") {
      // ignore safe flags
    } else if (!t.startsWith("-") && !url) {
      url = t;
    }
  }

  if (!url) {
    throw new Error("未能从 cURL 命令中解析出 URL");
  }

  const params: KeyValue[] = [];
  let cleanUrl = url;
  const qIdx = url.indexOf("?");
  if (qIdx >= 0) {
    const queryStr = url.slice(qIdx + 1).split("#")[0];
    cleanUrl = url.slice(0, qIdx);
    const sp = new URLSearchParams(queryStr);
    sp.forEach((value, key) => {
      params.push({ id: uid(), key, value, enabled: true });
    });
  }

  const rawBody = dataParts.join("&");
  let bodyType: ApiRequest["bodyType"] = "none";
  let body = "";
  let formData: KeyValue[] = [];

  if (rawBody.length > 0) {
    if (!method) method = "POST";
    const ct = headers.find((h) => h.key.toLowerCase() === "content-type")?.value.toLowerCase() || "";
    if (ct.includes("application/json") || rawBody.trim().startsWith("{") || rawBody.trim().startsWith("[")) {
      bodyType = "json";
      try {
        body = JSON.stringify(JSON.parse(rawBody), null, 2);
      } catch {
        body = rawBody;
      }
    } else if (ct.includes("application/x-www-form-urlencoded")) {
      bodyType = "urlencoded";
      const sp = new URLSearchParams(rawBody);
      sp.forEach((value, key) => {
        formData.push({ id: uid(), key, value, enabled: true });
      });
    } else {
      bodyType = "text";
      body = rawBody;
    }
  }

  let name = cleanUrl;
  try {
    const parsed = new URL(cleanUrl.startsWith("http") ? cleanUrl : `http://${cleanUrl}`);
    name = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : parsed.hostname;
  } catch {
    name = cleanUrl.slice(0, 32);
  }

  return {
    id: uid(),
    folderId,
    name: `${method || "GET"} ${name}`,
    method: method || "GET",
    url: cleanUrl,
    params,
    headers,
    auth,
    bodyType,
    body,
    formData,
    multipartData: [],
    binaryPath: "",
    tests: [],
    settings: {
      timeoutMs: 30000,
      ignoreSsl,
      followRedirects: true,
    },
    updatedAt: new Date().toISOString(),
  };
}

function interpolate(input: string, env?: Environment): string {
  if (!env) return input;
  const map = new Map<string, string>();
  for (const kv of env.variables) {
    if (kv.enabled && kv.key.trim()) map.set(kv.key.trim(), kv.value);
  }
  return input.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key) =>
    map.has(key) ? (map.get(key) as string) : match
  );
}

function escapeShell(str: string): string {
  return `'${str.replace(/'/g, "'\\''")}'`;
}

export function toCurl(req: ApiRequest, env?: Environment): string {
  const parts: string[] = ["curl"];
  if (req.settings.ignoreSsl) parts.push("-k");
  if (req.method !== "GET") parts.push(`-X ${req.method}`);

  let fullUrl = interpolate(req.url.trim(), env);
  const enabledParams = req.params.filter((p) => p.enabled && p.key.trim());
  if (enabledParams.length > 0) {
    const sp = new URLSearchParams();
    for (const p of enabledParams) {
      sp.append(interpolate(p.key.trim(), env), interpolate(p.value, env));
    }
    fullUrl += (fullUrl.includes("?") ? "&" : "?") + sp.toString();
  }
  parts.push(escapeShell(fullUrl));

  const hasAuthHeader = req.headers.some(
    (h) => h.enabled && h.key.trim().toLowerCase() === "authorization"
  );
  if (!hasAuthHeader) {
    if (req.auth.type === "bearer" && req.auth.token.trim()) {
      parts.push(`-H ${escapeShell(`Authorization: Bearer ${interpolate(req.auth.token.trim(), env)}`)}`);
    } else if (req.auth.type === "basic") {
      parts.push(
        `-u ${escapeShell(`${interpolate(req.auth.username, env)}:${interpolate(req.auth.password, env)}`)}`
      );
    }
  }

  for (const h of req.headers) {
    if (h.enabled && h.key.trim()) {
      parts.push(
        `-H ${escapeShell(`${interpolate(h.key.trim(), env)}: ${interpolate(h.value, env)}`)}`
      );
    }
  }

  if (req.bodyType === "json" && req.body.trim()) {
    const hasCt = req.headers.some(
      (h) => h.enabled && h.key.trim().toLowerCase() === "content-type"
    );
    if (!hasCt) parts.push(`-H 'Content-Type: application/json'`);
    parts.push(`--data-raw ${escapeShell(interpolate(req.body, env))}`);
  } else if (req.bodyType === "text" && req.body.trim()) {
    parts.push(`--data-raw ${escapeShell(interpolate(req.body, env))}`);
  } else if (req.bodyType === "urlencoded") {
    for (const kv of req.formData) {
      if (kv.enabled && kv.key.trim()) {
        parts.push(
          `--data-urlencode ${escapeShell(`${interpolate(kv.key.trim(), env)}=${interpolate(kv.value, env)}`)}`
        );
      }
    }
  }

  return parts.join(" \\\n  ");
}
