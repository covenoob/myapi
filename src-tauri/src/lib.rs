mod http;
mod models;
mod storage;

use tauri::AppHandle;

use crate::models::{ApiRequest, Environment, HttpResponseOutput, Workspace};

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
async fn send_request(
    request: ApiRequest,
    environment: Option<Environment>,
) -> Result<HttpResponseOutput, String> {
    http::execute_request(request, environment).await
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
            send_request
        ])
        .run(tauri::generate_context!())
        .expect("error while running MyAPI");
}
