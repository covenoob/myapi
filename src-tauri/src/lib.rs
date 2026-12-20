mod http;
mod models;
mod storage;

use std::fs;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use tauri::AppHandle;

use crate::models::{ApiRequest, AuthConfig, Environment, HttpResponseOutput, Workspace};

#[tauri::command]
fn load_workspace(app: AppHandle) -> Result<Workspace, String> {
    storage::load_workspace(&app)
}

#[tauri::command]
fn save_workspace(app: AppHandle, workspace: Workspace) -> Result<(), String> {
    storage::save_workspace(&app, &workspace)
}

#[tauri::command]
fn get_data_path(app: AppHandle) -> Result<String, String> {
    let path = storage::workspace_file_path(&app)?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn export_workspace_to_file(path: String, workspace: Workspace) -> Result<(), String> {
    storage::write_json_file(&path, &workspace)
}

#[tauri::command]
fn import_workspace_from_file(path: String) -> Result<Workspace, String> {
    storage::read_json_file(&path)
}

#[tauri::command]
fn save_bytes_to_file(
    path: String,
    base64_data: Option<String>,
    text_data: Option<String>,
) -> Result<(), String> {
    if let Some(b64) = base64_data {
        let bytes = BASE64
            .decode(b64)
            .map_err(|e| format!("解码响应内容失败: {e}"))?;
        fs::write(&path, bytes).map_err(|e| format!("保存文件失败: {e}"))
    } else if let Some(text) = text_data {
        fs::write(&path, text).map_err(|e| format!("保存文件失败: {e}"))
    } else {
        Err("没有可保存的内容".to_string())
    }
}

#[tauri::command]
async fn send_request(
    request: ApiRequest,
    environment: Option<Environment>,
    folder_auth: Option<AuthConfig>,
) -> Result<HttpResponseOutput, String> {
    http::execute_request(request, environment, folder_auth).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            save_workspace,
            get_data_path,
            export_workspace_to_file,
            import_workspace_from_file,
            save_bytes_to_file,
            send_request
        ])
        .run(tauri::generate_context!())
        .expect("error while running MyAPI");
}
