use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyValue {
    pub id: String,
    pub key: String,
    pub value: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FormField {
    pub id: String,
    pub key: String,
    #[serde(default)]
    pub value: String,
    #[serde(default = "default_field_type")]
    pub field_type: String, // "text" | "file"
    #[serde(default)]
    pub file_path: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

fn default_field_type() -> String {
    "text".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestRule {
    pub id: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    pub target: String, // "status" | "duration" | "body" | "jsonPath"
    #[serde(default)]
    pub property: String,
    pub operator: String, // "eq" | "neq" | "gt" | "lt" | "contains" | "exists"
    #[serde(default)]
    pub expected: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthConfig {
    #[serde(rename = "type")]
    pub auth_type: String, // "none" | "inherit" | "apikey" | "bearer" | "basic"
    #[serde(default)]
    pub token: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub api_key: String,
    #[serde(default)]
    pub api_value: String,
    #[serde(default = "default_add_to")]
    pub add_to: String, // "header" | "query"
}

fn default_add_to() -> String {
    "header".to_string()
}

impl Default for AuthConfig {
    fn default() -> Self {
        Self {
            auth_type: "none".to_string(),
            token: String::new(),
            username: String::new(),
            password: String::new(),
            api_key: String::new(),
            api_value: String::new(),
            add_to: default_add_to(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestSettings {
    #[serde(default = "default_timeout_ms")]
    pub timeout_ms: u64,
    #[serde(default)]
    pub ignore_ssl: bool,
    #[serde(default = "default_true")]
    pub follow_redirects: bool,
}

fn default_timeout_ms() -> u64 {
    30_000
}

fn default_true() -> bool {
    true
}

impl Default for RequestSettings {
    fn default() -> Self {
        Self {
            timeout_ms: default_timeout_ms(),
            ignore_ssl: false,
            follow_redirects: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalSettings {
    #[serde(default = "default_theme")]
    pub theme: String, // "dark" | "light" | "system"
    #[serde(default = "default_font_size")]
    pub font_size: u32,
    #[serde(default = "default_timeout_ms")]
    pub default_timeout_ms: u64,
    #[serde(default)]
    pub default_ignore_ssl: bool,
    #[serde(default = "default_true")]
    pub default_follow_redirects: bool,
}

fn default_theme() -> String {
    "dark".to_string()
}

fn default_font_size() -> u32 {
    12
}

impl Default for GlobalSettings {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            font_size: default_font_size(),
            default_timeout_ms: default_timeout_ms(),
            default_ignore_ssl: false,
            default_follow_redirects: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub created_at: String,
    #[serde(default)]
    pub auth: Option<AuthConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiRequest {
    pub id: String,
    pub folder_id: String,
    pub name: String,
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub params: Vec<KeyValue>,
    #[serde(default)]
    pub headers: Vec<KeyValue>,
    #[serde(default)]
    pub auth: AuthConfig,
    #[serde(default = "default_body_type")]
    pub body_type: String, // "none" | "json" | "text" | "urlencoded" | "multipart" | "binary"
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub form_data: Vec<KeyValue>,
    #[serde(default)]
    pub multipart_data: Vec<FormField>,
    #[serde(default)]
    pub binary_path: String,
    #[serde(default)]
    pub tests: Vec<TestRule>,
    #[serde(default)]
    pub settings: RequestSettings,
    pub updated_at: String,
}

fn default_body_type() -> String {
    "none".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Environment {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub variables: Vec<KeyValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryItem {
    pub id: String,
    pub request: ApiRequest,
    pub status: u16,
    pub duration_ms: u128,
    pub sent_at: String,
    #[serde(default)]
    pub response: Option<HttpResponseOutput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub active_env_id: Option<String>,
    #[serde(default)]
    pub settings: GlobalSettings,
    #[serde(default)]
    pub environments: Vec<Environment>,
    #[serde(default)]
    pub folders: Vec<Folder>,
    #[serde(default)]
    pub requests: Vec<ApiRequest>,
    #[serde(default)]
    pub history: Vec<HistoryItem>,
}

fn default_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponseOutput {
    pub status: u16,
    pub status_text: String,
    pub duration_ms: u128,
    pub size_bytes: usize,
    pub headers: Vec<KeyValue>,
    pub body: String,
    pub final_url: String,
    pub is_json: bool,
    #[serde(default)]
    pub content_type: String,
    #[serde(default)]
    pub body_base64: Option<String>,
}
