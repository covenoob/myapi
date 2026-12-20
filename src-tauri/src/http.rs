use std::collections::HashMap;
use std::str::FromStr;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use regex::Regex;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, AUTHORIZATION, CONTENT_TYPE};
use reqwest::redirect::Policy;
use reqwest::{Client, Method};
use url::Url;
use uuid::Uuid;

use crate::models::{ApiRequest, Environment, HttpResponseOutput, KeyValue};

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
            let name = HeaderName::from_str(&k)
                .map_err(|_| format!("无效的 Header 名称: {k}"))?;
            let value = HeaderValue::from_str(&v)
                .map_err(|_| format!("无效的 Header 值 ({k}): {v}"))?;
            headers.insert(name, value);
        }
    }

    // Apply Auth shortcut if Authorization header not explicitly set
    if !headers.contains_key(AUTHORIZATION) {
        match req.auth.auth_type.as_str() {
            "bearer" => {
                let token = interpolate(req.auth.token.trim(), &vars);
                if !token.is_empty() {
                    let val = HeaderValue::from_str(&format!("Bearer {token}"))
                        .map_err(|e| format!("Bearer Token 无效: {e}"))?;
                    headers.insert(AUTHORIZATION, val);
                }
            }
            "basic" => {
                let user = interpolate(&req.auth.username, &vars);
                let pass = interpolate(&req.auth.password, &vars);
                let encoded = BASE64.encode(format!("{user}:{pass}"));
                let val = HeaderValue::from_str(&format!("Basic {encoded}"))
                    .map_err(|e| format!("Basic Auth 无效: {e}"))?;
                headers.insert(AUTHORIZATION, val);
            }
            _ => {}
        }
    }

    let mut builder = client.request(method, parsed_url.clone()).headers(headers.clone());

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
        _ => {}
    }

    let started = Instant::now();
    let resp = builder
        .send()
        .await
        .map_err(|e| format!("请求失败: {e}"))?;
    let status = resp.status();
    let final_url = resp.url().to_string();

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

    let raw_body = String::from_utf8_lossy(&bytes).to_string();
    let is_json = serde_json::from_str::<serde_json::Value>(&raw_body).is_ok();

    Ok(HttpResponseOutput {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or("").to_string(),
        duration_ms,
        size_bytes,
        headers: resp_headers,
        body: raw_body,
        final_url,
        is_json,
    })
}
