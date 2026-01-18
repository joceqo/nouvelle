use super::model_manager::{DownloadProgress, ModelManager};
use super::transcriber::{TranscriptSegment, Transcriber};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Mutex;

pub struct WhisperState {
    pub model_manager: ModelManager,
    pub transcriber: Arc<Mutex<Transcriber>>,
    pub default_model: String,
}

impl WhisperState {
    pub fn new() -> Self {
        Self {
            model_manager: ModelManager::default(),
            transcriber: Arc::new(Mutex::new(Transcriber::new())),
            default_model: "medium".to_string(),
        }
    }
}

impl Default for WhisperState {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelStatusResponse {
    pub is_downloaded: bool,
    pub model_path: Option<String>,
    pub model_size: u64,
    pub model_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgressEvent {
    pub progress: f64,
    pub bytes_downloaded: u64,
    pub total_bytes: u64,
    pub status: String,
}

#[tauri::command]
pub async fn get_model_status(
    state: State<'_, WhisperState>,
) -> Result<ModelStatusResponse, String> {
    let status = state.model_manager.get_status(&state.default_model);
    Ok(ModelStatusResponse {
        is_downloaded: status.is_downloaded,
        model_path: status.model_path,
        model_size: status.model_size,
        model_name: status.model_name,
    })
}

#[tauri::command]
pub async fn download_model(
    model: Option<String>,
    app: AppHandle,
    state: State<'_, WhisperState>,
) -> Result<(), String> {
    let model_name = model.unwrap_or_else(|| state.default_model.clone());
    let app_clone = app.clone();

    state
        .model_manager
        .download_model(&model_name, move |progress: DownloadProgress| {
            let _ = app_clone.emit(
                "model-download-progress",
                DownloadProgressEvent {
                    progress: progress.progress,
                    bytes_downloaded: progress.bytes_downloaded,
                    total_bytes: progress.total_bytes,
                    status: progress.status,
                },
            );
        })
        .await
        .map_err(|e| e.to_string())?;

    // Load model after download
    let model_path = state.model_manager.get_model_path(&model_name);
    let transcriber = state.transcriber.lock().await;
    transcriber
        .load_model(&model_path)
        .await
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub async fn transcribe_audio(
    audio_data: Vec<u8>,
    language: Option<String>,
    state: State<'_, WhisperState>,
) -> Result<Vec<TranscriptSegment>, String> {
    let transcriber = state.transcriber.lock().await;

    // Check if model is loaded, if not try to load it
    if !transcriber.is_loaded().await {
        let model_path = state.model_manager.get_model_path(&state.default_model);
        if !model_path.exists() {
            return Err("Model not downloaded. Please download a model first.".to_string());
        }
        transcriber
            .load_model(&model_path)
            .await
            .map_err(|e| e.to_string())?;
    }

    transcriber
        .transcribe(audio_data, language)
        .await
        .map_err(|e| e.to_string())
}
