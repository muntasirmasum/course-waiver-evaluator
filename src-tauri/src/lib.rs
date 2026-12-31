use std::time::Duration;

/// Lightweight HTTP proxy command for local or on-premise campus Ollama servers.
/// Running HTTP requests from Rust avoids WebView CORS limitations while keeping
/// the app strictly local / on-premise.
#[tauri::command]
async fn ollama_proxy(
    url: String,
    method: String,
    body: Option<String>,
    timeout_secs: Option<u64>,
) -> Result<String, String> {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("Ollama URL must start with http:// or https://".into());
    }

    let timeout = Duration::from_secs(timeout_secs.unwrap_or(120).clamp(2, 600));
    let client = reqwest::Client::builder()
        .timeout(timeout)
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let req = match method.to_uppercase().as_str() {
        "GET" => client.get(&url),
        "POST" => {
            let mut r = client
                .post(&url)
                .header("Content-Type", "application/json");
            if let Some(payload) = body {
                r = r.body(payload);
            }
            r
        }
        other => return Err(format!("Unsupported HTTP method: {other}")),
    };

    let resp = req
        .send()
        .await
        .map_err(|e| format!("Could not connect to Ollama: {e}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Failed reading Ollama response: {e}"))?;

    if !status.is_success() {
        return Err(format!("Ollama returned HTTP {}: {}", status.as_u16(), text));
    }

    Ok(text)
}

/// Trigger the native OS print dialog (WKWebView NSPrintOperation on macOS,
/// WebView2 print on Windows). JavaScript `window.print()` is a no-op inside
/// macOS WKWebView, so routing through Tauri's native `window.print()` fixes
/// Print / Save as PDF on macOS.
#[tauri::command]
fn print_current_window(window: tauri::WebviewWindow) -> Result<(), String> {
    window
        .print()
        .map_err(|e| format!("Failed to open native print dialog: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![ollama_proxy, print_current_window])
        .run(tauri::generate_context!())
        .expect("error while running Course Waiver Evaluator");
}
