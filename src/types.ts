export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";

export type BodyType = "none" | "json" | "text" | "urlencoded";
export type AuthType = "none" | "bearer" | "basic";

export interface KeyValue {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

export interface AuthConfig {
  type: AuthType;
  token: string;
  username: string;
  password: string;
}

export interface RequestSettings {
  timeoutMs: number;
  ignoreSsl: boolean;
  followRedirects: boolean;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: string;
}

export interface ApiRequest {
  id: string;
  folderId: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValue[];
  headers: KeyValue[];
  auth: AuthConfig;
  bodyType: BodyType;
  body: string;
  formData: KeyValue[];
  settings: RequestSettings;
  updatedAt: string;
}

export interface Environment {
  id: string;
  name: string;
  variables: KeyValue[];
}

export interface HistoryItem {
  id: string;
  request: ApiRequest;
  status: number;
  durationMs: number;
  sentAt: string;
}

export interface Workspace {
  version: number;
  activeEnvId: string | null;
  environments: Environment[];
  folders: Folder[];
  requests: ApiRequest[];
  history: HistoryItem[];
}

export interface HttpResponseOutput {
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  headers: KeyValue[];
  body: string;
  finalUrl: string;
  isJson: boolean;
}

export const HTTP_METHODS: HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];

export const METHOD_COLOR: Record<HttpMethod, string> = {
  GET: "text-emerald-400",
  POST: "text-amber-400",
  PUT: "text-sky-400",
  PATCH: "text-violet-400",
  DELETE: "text-rose-400",
  HEAD: "text-cyan-400",
  OPTIONS: "text-slate-400",
};

export function uid(): string {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createEmptyKV(): KeyValue {
  return { id: uid(), key: "", value: "", enabled: true };
}

export function createNewRequest(folderId: string, name = "新建接口"): ApiRequest {
  return {
    id: uid(),
    folderId,
    name,
    method: "GET",
    url: "{{baseUrl}}/",
    params: [],
    headers: [],
    auth: { type: "none", token: "", username: "", password: "" },
    bodyType: "none",
    body: "",
    formData: [],
    settings: {
      timeoutMs: 30000,
      ignoreSsl: false,
      followRedirects: true,
    },
    updatedAt: new Date().toISOString(),
  };
}
