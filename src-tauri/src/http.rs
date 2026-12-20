use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::str::FromStr;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use regex::Regex;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, AUTHORIZATION, CONTENT_TYPE};
use reqwest::multipart::{Form, Part};
use reqwest::redirect::Policy;
use reqwest::{Client, Method};
use url::Url;
use uuid::Uuid;

use crate::models::{ApiRequest, AuthConfig, Environment, HttpResponseOutput, KeyValue};

fn build_var_map(env: Option<&Environment>) -> HashMap<String, String> {
    let mut map = HashMap::new();
    if let Some(environment) = env {
        for kv in &environment.variables {
            if kv.enabled && !kv.key.trim().is_empty() {
                map.insert(kv.key.trim().to_string(), kv.value.clone());
            }
        }
    }
    map
}

pub fn interpolate(input: &str, vars: &HashMap<String, String>) -> String {
    if vars.is_empty() || !input.contains("{{") {
        return input.to_string();
    }
    let re = Regex::new(r"\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}").unwrap();
    re.replace_all(input, |caps: &regex::Captures| {
        let key = &caps[1];
        vars.get(key)
            .cloned()
            .unwrap_or_else(|| caps[0].to_string())
    })
    .to_string()
}

pub async fn execute_request(
    req: ApiRequest,
    env: Option<Environment>,
    folder_auth: Option<AuthConfig>,
) -> Result<HttpResponseOutput, String> {
    let vars = build_var_map(env.as_ref());

    let raw_url = interpolate(req.url.trim(), &vars);
    if raw_url.is_empty() {
        return Err("请求 URL 不能为空".to_string());
    }

    let normalized_url = if raw_url.starts_with("http://") || raw_url.starts_with("https://") {
        raw_url
    } else {
        format!("http://{raw_url}")
    };

    let mut parsed_url =
        Url::parse(&normalized_url).map_err(|e| format!("URL 格式无效 ({normalized_url}): {e}"))?;

    for kv in &req.params {
        if kv.enabled && !kv.key.trim().is_empty() {
            let k = interpolate(kv.key.trim(), &vars);
            let v = interpolate(&kv.value, &vars);
            parsed_url.query_pairs_mut().append_pair(&k, &v);
        }
    }

    // Resolve effective auth (supports inherit from folder)
    let effective_auth: &AuthConfig = if req.auth.auth_type == "inherit" {
        folder_auth.as_ref().unwrap_or(&req.auth)
    } else {
        &req.auth
    };

    let method = Method::from_str(&req.method.to_uppercase())
        .map_err(|_| format!("不支持的 HTTP Method: {}", req.method))?;

    let timeout = Duration::from_millis(req.settings.timeout_ms.max(1000));
    let redirect = if req.settings.follow_redirects {
        Policy::limited(10)
    } else {
        Policy::none()
    };

    let client = Client::builder()
        .timeout(timeout)
        .danger_accept_invalid_certs(req.settings.ignore_ssl)
        .redirect(redirect)
        .build()
        .map_err(|e| format!("创建 HTTP 客户端失败: {e}"))?;

    let mut headers = HeaderMap::new();
    for kv in &req.headers {
        if kv.enabled && !kv.key.trim().is_empty() {
            let k = interpolate(kv.key.trim(), &vars);
            let v = interpolate(&kv.value, &vars);
            let name =
                HeaderName::from_str(&k).map_err(|_| format!("无效的 Header 名称: {k}"))?;
            let value = HeaderValue::from_str(&v)
                .map_err(|_| format!("无效的 Header 值 ({k}): {v}"))?;
            headers.insert(name, value);
        }
    }

    // Apply Auth
    match effective_auth.auth_type.as_str() {
        "apikey" => {
            let key = interpolate(effective_auth.api_key.trim(), &vars);
            let value = interpolate(&effective_auth.api_value, &vars);
            if !key.is_empty() {
                if effective_auth.add_to == "query" {
                    parsed_url.query_pairs_mut().append_pair(&key, &value);
                } else {
                    let name = HeaderName::from_str(&key)
                        .map_err(|_| format!("API Key Header 名称无效: {key}"))?;
                    if !headers.contains_key(&name) {
                        let val = HeaderValue::from_str(&value)
                            .map_err(|_| format!("API Key Header 值无效 ({key})"))?;
                        headers.insert(name, val);
                    }
                }
            }
        }
        "bearer" => {
            if !headers.contains_key(AUTHORIZATION) {
                let token = interpolate(effective_auth.token.trim(), &vars);
                if !token.is_empty() {
                    let val = HeaderValue::from_str(&format!("Bearer {token}"))
                        .map_err(|e| format!("Bearer Token 无效: {e}"))?;
                    headers.insert(AUTHORIZATION, val);
                }
            }
        }
        "basic" => {
            if !headers.contains_key(AUTHORIZATION) {
                let user = interpolate(&effective_auth.username, &vars);
                let pass = interpolate(&effective_auth.password, &vars);
                let encoded = BASE64.encode(format!("{user}:{pass}"));
                let val = HeaderValue::from_str(&format!("Basic {encoded}"))
                    .map_err(|e| format!("Basic Auth 无效: {e}"))?;
                headers.insert(AUTHORIZATION, val);
            }
        }
        _ => {}
    }

    let mut builder = client
        .request(method, parsed_url.clone())
        .headers(headers.clone());

    match req.body_type.as_str() {
        "json" => {
            if !headers.contains_key(CONTENT_TYPE) {
                builder = builder.header(CONTENT_TYPE, "application/json; charset=utf-8");
            }
            let body = interpolate(&req.body, &vars);
            builder = builder.body(body);
        }
        "text" => {
            if !headers.contains_key(CONTENT_TYPE) {
                builder = builder.header(CONTENT_TYPE, "text/plain; charset=utf-8");
            }
            let body = interpolate(&req.body, &vars);
            builder = builder.body(body);
        }
        "urlencoded" => {
            let pairs: Vec<(String, String)> = req
                .form_data
                .iter()
                .filter(|kv| kv.enabled && !kv.key.trim().is_empty())
                .map(|kv| {
                    (
                        interpolate(kv.key.trim(), &vars),
                        interpolate(&kv.value, &vars),
                    )
                })
                .collect();
            builder = builder.form(&pairs);
        }
        "multipart" => {
            let mut form = Form::new();
            for field in &req.multipart_data {
                if !field.enabled || field.key.trim().is_empty() {
                    continue;
                }
                let k = interpolate(field.key.trim(), &vars);
                if field.field_type == "file" {
                    let path_str = field.file_path.trim();
                    if path_str.is_empty() {
                        continue;
                    }
                    let file_bytes = fs::read(path_str)
                        .map_err(|e| format!("读取上传文件失败 ({path_str}): {e}"))?;
                    let file_name = Path::new(path_str)
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("file")
                        .to_string();
                    let part = Part::bytes(file_bytes).file_name(file_name);
                    form = form.part(k, part);
                } else {
                    let v = interpolate(&field.value, &vars);
                    form = form.text(k, v);
                }
            }
            builder = builder.multipart(form);
        }
        "binary" => {
            let path_str = req.binary_path.trim();
            if path_str.is_empty() {
                return Err("请选择要上传的二进制文件".to_string());
            }
            let file_bytes = fs::read(path_str)
                .map_err(|e| format!("读取二进制文件失败 ({path_str}): {e}"))?;
            if !headers.contains_key(CONTENT_TYPE) {
                builder = builder.header(CONTENT_TYPE, "application/octet-stream");
            }
            builder = builder.body(file_bytes);
        }
        _ => {}
    }

    let started = Instant::now();
    let resp = builder.send().await.map_err(|e| format!("请求失败: {e}"))?;
    let status = resp.status();
    let final_url = resp.url().to_string();

    let content_type = resp
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let resp_headers: Vec<KeyValue> = resp
        .headers()
        .iter()
        .map(|(k, v)| KeyValue {
            id: Uuid::new_v4().to_string(),
            key: k.to_string(),
            value: v.to_str().unwrap_or("<binary>").to_string(),
            enabled: true,
        })
        .collect();

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("读取响应体失败: {e}"))?;
    let duration_ms = started.elapsed().as_millis();
    let size_bytes = bytes.len();

    let ct_lower = content_type.to_lowercase();
    let is_binary_ct = ct_lower.starts_with("image/")
        || ct_lower.starts_with("audio/")
        || ct_lower.starts_with("video/")
        || ct_lower.contains("application/octet-stream")
        || ct_lower.contains("application/pdf")
        || ct_lower.contains("application/zip");
    let is_utf8 = std::str::from_utf8(&bytes).is_ok();

    let body_base64 = if (is_binary_ct || !is_utf8) && size_bytes <= 10 * 1024 * 1024 {
        Some(BASE64.encode(&bytes))
    } else {
        None
    };

    let raw_body = if ct_lower.starts_with("image/") {
        String::new()
    } else {
        String::from_utf8_lossy(&bytes).to_string()
    };
    let is_json = !raw_body.is_empty() && serde_json::from_str::<serde_json::Value>(&raw_body).is_ok();

    Ok(HttpResponseOutput {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or("").to_string(),
        duration_ms,
        size_bytes,
        headers: resp_headers,
        body: raw_body,
        final_url,
        is_json,
        content_type,
        body_base64,
    })
}
