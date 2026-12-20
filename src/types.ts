export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";

export type BodyType =
  | "none"
  | "json"
  | "text"
  | "urlencoded"
  | "multipart"
  | "binary";

export type AuthType = "none" | "inherit" | "apikey" | "bearer" | "basic";

export type ThemeMode =
  | "dark"
  | "light"
  | "system"
  | "solarized"
  | "ocean"
  | "dracula"
  | "nord"
  | "monokai";

export interface KeyValue {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

export interface FormField {
  id: string;
  key: string;
  value: string;
  fieldType: "text" | "file";
  filePath: string;
  enabled: boolean;
}

export type TestTarget = "status" | "duration" | "body" | "jsonPath";
export type TestOperator = "eq" | "neq" | "gt" | "lt" | "contains" | "exists";

export interface TestRule {
  id: string;
  enabled: boolean;
  target: TestTarget;
  property: string;
  operator: TestOperator;
  expected: string;
}

export interface TestResult {
  ruleId: string;
  label: string;
  passed: boolean;
  actual: string;
  message: string;
}

export interface AuthConfig {
  type: AuthType;
  token: string;
  username: string;
  password: string;
  apiKey: string;
  apiValue: string;
  addTo: "header" | "query";
}

export interface RequestSettings {
  timeoutMs: number;
  ignoreSsl: boolean;
  followRedirects: boolean;
}

export interface GlobalSettings {
  theme: ThemeMode;
  fontSize: number;
  defaultTimeoutMs: number;
  defaultIgnoreSsl: boolean;
  defaultFollowRedirects: boolean;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: string;
  auth?: AuthConfig | null;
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
  multipartData: FormField[];
  binaryPath: string;
  tests: TestRule[];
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
  response?: HttpResponseOutput | null;
}

export interface Workspace {
  version: number;
  activeEnvId: string | null;
  settings: GlobalSettings;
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
  contentType: string;
  bodyBase64?: string | null;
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

export const DEFAULT_GLOBAL_SETTINGS: GlobalSettings = {
  theme: "dark",
  fontSize: 12,
  defaultTimeoutMs: 30000,
  defaultIgnoreSsl: false,
  defaultFollowRedirects: true,
};

export function uid(): string {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createEmptyKV(): KeyValue {
  return { id: uid(), key: "", value: "", enabled: true };
}

export function createEmptyAuth(type: AuthType = "none"): AuthConfig {
  return {
    type,
    token: "",
    username: "",
    password: "",
    apiKey: "",
    apiValue: "",
    addTo: "header",
  };
}

export function createEmptyFormField(fieldType: "text" | "file" = "text"): FormField {
  return {
    id: uid(),
    key: "",
    value: "",
    fieldType,
    filePath: "",
    enabled: true,
  };
}

export function createEmptyTestRule(): TestRule {
  return {
    id: uid(),
    enabled: true,
    target: "status",
    property: "",
    operator: "eq",
    expected: "200",
  };
}

export function createNewRequest(
  folderId: string,
  name = "新建接口",
  defaults?: Partial<GlobalSettings>
): ApiRequest {
  return {
    id: uid(),
    folderId,
    name,
    method: "GET",
    url: "{{baseUrl}}/",
    params: [],
    headers: [],
    auth: createEmptyAuth("none"),
    bodyType: "none",
    body: "",
    formData: [],
    multipartData: [],
    binaryPath: "",
    tests: [],
    settings: {
      timeoutMs: defaults?.defaultTimeoutMs ?? 30000,
      ignoreSsl: defaults?.defaultIgnoreSsl ?? false,
      followRedirects: defaults?.defaultFollowRedirects ?? true,
    },
    updatedAt: new Date().toISOString(),
  };
}
