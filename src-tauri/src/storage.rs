use std::fs;
use std::path::PathBuf;

use chrono::Utc;
use tauri::{AppHandle, Manager};
use uuid::Uuid;

use crate::models::{
    ApiRequest, AuthConfig, Environment, Folder, GlobalSettings, KeyValue, RequestSettings,
    Workspace,
};

pub fn workspace_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法获取应用数据目录: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("创建数据目录失败: {e}"))?;
    Ok(dir.join("data.json"))
}

pub fn default_workspace() -> Workspace {
    let now = Utc::now().to_rfc3339();
    let folder_id = Uuid::new_v4().to_string();
    let env_id = Uuid::new_v4().to_string();

    Workspace {
        version: 1,
        active_env_id: Some(env_id.clone()),
        settings: GlobalSettings::default(),
        environments: vec![Environment {
            id: env_id,
            name: "默认环境".to_string(),
            variables: vec![KeyValue {
                id: Uuid::new_v4().to_string(),
                key: "baseUrl".to_string(),
                value: "https://httpbin.org".to_string(),
                enabled: true,
            }],
        }],
        folders: vec![Folder {
            id: folder_id.clone(),
            name: "示例分组".to_string(),
            created_at: now.clone(),
            auth: None,
        }],
        requests: vec![
            ApiRequest {
                id: Uuid::new_v4().to_string(),
                folder_id: folder_id.clone(),
                name: "GET 示例".to_string(),
                method: "GET".to_string(),
                url: "{{baseUrl}}/get".to_string(),
                params: vec![KeyValue {
                    id: Uuid::new_v4().to_string(),
                    key: "hello".to_string(),
                    value: "myapi".to_string(),
                    enabled: true,
                }],
                headers: vec![KeyValue {
                    id: Uuid::new_v4().to_string(),
                    key: "Accept".to_string(),
                    value: "application/json".to_string(),
                    enabled: true,
                }],
                auth: AuthConfig::default(),
                body_type: "none".to_string(),
                body: String::new(),
                form_data: vec![],
                multipart_data: vec![],
                binary_path: String::new(),
                tests: vec![],
                settings: RequestSettings::default(),
                updated_at: now.clone(),
            },
            ApiRequest {
                id: Uuid::new_v4().to_string(),
                folder_id,
                name: "POST JSON 示例".to_string(),
                method: "POST".to_string(),
                url: "{{baseUrl}}/post".to_string(),
                params: vec![],
                headers: vec![],
                auth: AuthConfig::default(),
                body_type: "json".to_string(),
                body: "{\n  \"name\": \"MyAPI\",\n  \"version\": \"0.2.0\"\n}".to_string(),
                form_data: vec![],
                multipart_data: vec![],
                binary_path: String::new(),
                tests: vec![],
                settings: RequestSettings::default(),
                updated_at: now,
            },
        ],
        history: vec![],
    }
}

pub fn load_workspace(app: &AppHandle) -> Result<Workspace, String> {
    let path = workspace_file_path(app)?;
    if !path.exists() {
        let ws = default_workspace();
        save_workspace(app, &ws)?;
        return Ok(ws);
    }

    let raw = fs::read_to_string(&path).map_err(|e| format!("读取数据文件失败: {e}"))?;
    let ws: Workspace =
        serde_json::from_str(&raw).map_err(|e| format!("解析 data.json 失败: {e}"))?;
    Ok(ws)
}

pub fn save_workspace(app: &AppHandle, workspace: &Workspace) -> Result<(), String> {
    let path = workspace_file_path(app)?;
    let content =
        serde_json::to_string_pretty(workspace).map_err(|e| format!("序列化失败: {e}"))?;
    fs::write(&path, content).map_err(|e| format!("写入数据文件失败: {e}"))?;
    Ok(())
}

pub fn write_json_file(path: &str, workspace: &Workspace) -> Result<(), String> {
    let content =
        serde_json::to_string_pretty(workspace).map_err(|e| format!("序列化失败: {e}"))?;
    fs::write(path, content).map_err(|e| format!("导出文件失败: {e}"))
}

pub fn read_json_file(path: &str) -> Result<Workspace, String> {
    let raw = fs::read_to_string(path).map_err(|e| format!("读取导入文件失败: {e}"))?;
    serde_json::from_str(&raw).map_err(|e| format!("导入文件 JSON 格式不正确: {e}"))
}
