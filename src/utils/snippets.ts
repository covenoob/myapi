import { ApiRequest, AuthConfig, Environment } from "../types";

export type SnippetLang = "curl" | "fetch" | "axios" | "python" | "go";

export function buildEnvMap(env?: Environment): Map<string, string> {
  const map = new Map<string, string>();
  if (!env) return map;
  for (const kv of env.variables) {
    if (kv.enabled && kv.key.trim()) {
      map.set(kv.key.trim(), kv.value);
    }
  }
  return map;
}

export function interpolateText(input: string, env?: Environment): string {
  if (!env || !input.includes("{{")) return input;
  const map = buildEnvMap(env);
  return input.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key) =>
    map.has(key) ? (map.get(key) as string) : match
  );
}

export function extractTemplateVars(text: string): string[] {
  const found = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    found.add(m[1]);
  }
  return Array.from(found);
}

function resolveRequestParts(
  req: ApiRequest,
  env?: Environment,
  folderAuth?: AuthConfig | null
) {
  const effectiveAuth =
    req.auth.type === "inherit" && folderAuth ? folderAuth : req.auth;

  let url = interpolateText(req.url.trim(), env);
  const queryPairs: [string, string][] = [];
  for (const p of req.params) {
    if (p.enabled && p.key.trim()) {
      queryPairs.push([
        interpolateText(p.key.trim(), env),
        interpolateText(p.value, env),
      ]);
    }
  }

  const headers: Record<string, string> = {};
  for (const h of req.headers) {
    if (h.enabled && h.key.trim()) {
      headers[interpolateText(h.key.trim(), env)] = interpolateText(h.value, env);
    }
  }

  const hasAuthHeader = Object.keys(headers).some(
    (k) => k.toLowerCase() === "authorization"
  );

  if (effectiveAuth.type === "apikey" && effectiveAuth.apiKey.trim()) {
    const k = interpolateText(effectiveAuth.apiKey.trim(), env);
    const v = interpolateText(effectiveAuth.apiValue, env);
    if (effectiveAuth.addTo === "query") {
      queryPairs.push([k, v]);
    } else if (!headers[k]) {
      headers[k] = v;
    }
  } else if (
    effectiveAuth.type === "bearer" &&
    !hasAuthHeader &&
    effectiveAuth.token.trim()
  ) {
    headers["Authorization"] = `Bearer ${interpolateText(
      effectiveAuth.token.trim(),
      env
    )}`;
  } else if (effectiveAuth.type === "basic" && !hasAuthHeader) {
    const u = interpolateText(effectiveAuth.username, env);
    const p = interpolateText(effectiveAuth.password, env);
    headers["Authorization"] = `Basic ${btoa(`${u}:${p}`)}`;
  }

  if (queryPairs.length > 0) {
    const sp = new URLSearchParams();
    for (const [k, v] of queryPairs) sp.append(k, v);
    url += (url.includes("?") ? "&" : "?") + sp.toString();
  }

  const body = interpolateText(req.body, env);
  return { url, headers, body, effectiveAuth };
}

export function generateSnippet(
  lang: SnippetLang,
  req: ApiRequest,
  env?: Environment,
  folderAuth?: AuthConfig | null
): string {
  const { url, headers, body } = resolveRequestParts(req, env, folderAuth);
  const method = req.method;

  if (lang === "curl") {
    const esc = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;
    const parts = ["curl"];
    if (req.settings.ignoreSsl) parts.push("-k");
    if (method !== "GET") parts.push(`-X ${method}`);
    parts.push(esc(url));
    for (const [k, v] of Object.entries(headers)) {
      parts.push(`-H ${esc(`${k}: ${v}`)}`);
    }
    if (req.bodyType === "json" && body.trim()) {
      if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type")) {
        parts.push(`-H 'Content-Type: application/json'`);
      }
      parts.push(`--data-raw ${esc(body)}`);
    } else if (req.bodyType === "text" && body.trim()) {
      parts.push(`--data-raw ${esc(body)}`);
    } else if (req.bodyType === "urlencoded") {
      for (const kv of req.formData) {
        if (kv.enabled && kv.key.trim()) {
          parts.push(
            `--data-urlencode ${esc(
              `${interpolateText(kv.key.trim(), env)}=${interpolateText(kv.value, env)}`
            )}`
          );
        }
      }
    } else if (req.bodyType === "multipart") {
      for (const f of req.multipartData) {
        if (!f.enabled || !f.key.trim()) continue;
        const k = interpolateText(f.key.trim(), env);
        if (f.fieldType === "file" && f.filePath) {
          parts.push(`-F ${esc(`${k}=@${f.filePath}`)}`);
        } else {
          parts.push(`-F ${esc(`${k}=${interpolateText(f.value, env)}`)}`);
        }
      }
    }
    return parts.join(" \\\n  ");
  }

  if (lang === "fetch") {
    const h = { ...headers };
    if (req.bodyType === "json" && !Object.keys(h).some((k) => k.toLowerCase() === "content-type")) {
      h["Content-Type"] = "application/json";
    }
    const opts: Record<string, unknown> = { method };
    if (Object.keys(h).length > 0) opts.headers = h;
    let bodyLine = "";
    if (req.bodyType === "json" && body.trim()) {
      bodyLine = `  body: ${JSON.stringify(body)},\n`;
    } else if (req.bodyType === "text" && body.trim()) {
      bodyLine = `  body: ${JSON.stringify(body)},\n`;
    }
    const headerLines =
      Object.keys(h).length > 0
        ? `  headers: ${JSON.stringify(h, null, 2).replace(/\n/g, "\n  ")},\n`
        : "";
    return `const res = await fetch(${JSON.stringify(url)}, {\n  method: ${JSON.stringify(method)},\n${headerLines}${bodyLine}});\nconst data = await res.json();\nconsole.log(data);`;
  }

  if (lang === "axios") {
    const h = { ...headers };
    if (req.bodyType === "json" && !Object.keys(h).some((k) => k.toLowerCase() === "content-type")) {
      h["Content-Type"] = "application/json";
    }
    const lines = [
      `import axios from "axios";`,
      ``,
      `const res = await axios({`,
      `  method: ${JSON.stringify(method.toLowerCase())},`,
      `  url: ${JSON.stringify(url)},`,
    ];
    if (Object.keys(h).length > 0) {
      lines.push(`  headers: ${JSON.stringify(h, null, 2).replace(/\n/g, "\n  ")},`);
    }
    if ((req.bodyType === "json" || req.bodyType === "text") && body.trim()) {
      lines.push(`  data: ${req.bodyType === "json" ? body : JSON.stringify(body)},`);
    }
    lines.push(`});`, `console.log(res.data);`);
    return lines.join("\n");
  }

  if (lang === "python") {
    const lines = [`import requests`, ``, `url = ${JSON.stringify(url)}`];
    if (Object.keys(headers).length > 0) {
      lines.push(`headers = ${JSON.stringify(headers, null, 2)}`);
    }
    let call = `requests.request(${JSON.stringify(method)}, url`;
    if (Object.keys(headers).length > 0) call += `, headers=headers`;
    if (req.bodyType === "json" && body.trim()) {
      lines.push(`payload = ${JSON.stringify(body)}`);
      call += `, data=payload`;
    } else if (req.bodyType === "text" && body.trim()) {
      lines.push(`payload = ${JSON.stringify(body)}`);
      call += `, data=payload`;
    }
    if (req.settings.ignoreSsl) call += `, verify=False`;
    call += `)`;
    lines.push(``, `res = ${call}`, `print(res.status_code, res.text)`);
    return lines.join("\n");
  }

  // Go
  const lines = [
    `package main`,
    ``,
    `import (`,
    `  "fmt"`,
    `  "io"`,
    `  "net/http"`,
    ...(body.trim() && (req.bodyType === "json" || req.bodyType === "text")
      ? [`  "strings"`]
      : []),
    `)`,
    ``,
    `func main() {`,
  ];
  if (body.trim() && (req.bodyType === "json" || req.bodyType === "text")) {
    lines.push(`  payload := strings.NewReader(${JSON.stringify(body)})`);
    lines.push(`  req, _ := http.NewRequest(${JSON.stringify(method)}, ${JSON.stringify(url)}, payload)`);
  } else {
    lines.push(`  req, _ := http.NewRequest(${JSON.stringify(method)}, ${JSON.stringify(url)}, nil)`);
  }
  for (const [k, v] of Object.entries(headers)) {
    lines.push(`  req.Header.Set(${JSON.stringify(k)}, ${JSON.stringify(v)})`);
  }
  lines.push(
    `  res, err := http.DefaultClient.Do(req)`,
    `  if err != nil { panic(err) }`,
    `  defer res.Body.Close()`,
    `  data, _ := io.ReadAll(res.Body)`,
    `  fmt.Println(res.Status, string(data))`,
    `}`
  );
  return lines.join("\n");
}
