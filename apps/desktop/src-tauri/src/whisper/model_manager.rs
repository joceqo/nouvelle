use directories::ProjectDirs;
use futures_util::StreamExt;
use reqwest::Client;
use std::path::PathBuf;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum ModelError {
    #[error("Failed to download model: {0}")]
    DownloadError(String),
    #[error("IO error: {0}")]
    IoError(#[from] std::io::Error),
    #[error("HTTP error: {0}")]
    HttpError(#[from] reqwest::Error),
    #[error("Unknown model: {0}")]
    UnknownModel(String),
}

#[derive(Debug, Clone)]
pub struct ModelInfo {
    pub name: String,
    pub url: String,
    pub size: u64,
}

impl ModelInfo {
    fn new(name: &str, filename: &str, size: u64) -> Self {
        Self {
            name: name.to_string(),
            url: format!(
                "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/{}",
                filename
            ),
            size,
        }
    }
}

pub fn get_available_models() -> Vec<ModelInfo> {
    vec![
        ModelInfo::new("tiny", "ggml-tiny.bin", 75_000_000),
        ModelInfo::new("base", "ggml-base.bin", 142_000_000),
        ModelInfo::new("small", "ggml-small.bin", 466_000_000),
        ModelInfo::new("medium", "ggml-medium.bin", 1_500_000_000),
        ModelInfo::new("large-v3", "ggml-large-v3.bin", 3_100_000_000),
    ]
}

#[derive(Debug, Clone)]
pub struct ModelStatus {
    pub is_downloaded: bool,
    pub model_path: Option<String>,
    pub model_size: u64,
    pub model_name: String,
}

#[derive(Debug, Clone)]
pub struct DownloadProgress {
    pub progress: f64,
    pub bytes_downloaded: u64,
    pub total_bytes: u64,
    pub status: String,
}

pub struct ModelManager {
    models_dir: PathBuf,
}

impl Default for ModelManager {
    fn default() -> Self {
        let models_dir = ProjectDirs::from("com", "novel", "desktop")
            .map(|dirs| dirs.data_dir().join("models"))
            .unwrap_or_else(|| PathBuf::from("./models"));

        Self { models_dir }
    }
}

impl ModelManager {
    pub fn get_model_path(&self, model_name: &str) -> PathBuf {
        let models = get_available_models();
        let model = models
            .iter()
            .find(|m| m.name == model_name)
            .unwrap_or(&models[3]); // Default to medium

        let filename = model
            .url
            .split('/')
            .last()
            .unwrap_or("ggml-medium.bin");

        self.models_dir.join(filename)
    }

    pub fn get_status(&self, model_name: &str) -> ModelStatus {
        let models = get_available_models();
        let model = models
            .iter()
            .find(|m| m.name == model_name)
            .cloned()
            .unwrap_or_else(|| models[3].clone());

        let model_path = self.get_model_path(&model.name);
        let is_downloaded = model_path.exists();

        ModelStatus {
            is_downloaded,
            model_path: if is_downloaded {
                Some(model_path.to_string_lossy().to_string())
            } else {
                None
            },
            model_size: model.size,
            model_name: model.name,
        }
    }

    pub async fn download_model<F>(
        &self,
        model_name: &str,
        progress_callback: F,
    ) -> Result<PathBuf, ModelError>
    where
        F: Fn(DownloadProgress) + Send + 'static,
    {
        let models = get_available_models();
        let model = models
            .iter()
            .find(|m| m.name == model_name)
            .ok_or_else(|| ModelError::UnknownModel(model_name.to_string()))?;

        // Ensure models directory exists
        std::fs::create_dir_all(&self.models_dir)?;

        let model_path = self.get_model_path(model_name);

        // Check if already downloaded
        if model_path.exists() {
            progress_callback(DownloadProgress {
                progress: 100.0,
                bytes_downloaded: model.size,
                total_bytes: model.size,
                status: "complete".to_string(),
            });
            return Ok(model_path);
        }

        // Download the model
        let client = Client::new();
        let response = client.get(&model.url).send().await?;

        let total_size = response.content_length().unwrap_or(model.size);
        let mut downloaded: u64 = 0;

        let mut file = std::fs::File::create(&model_path)?;
        let mut stream = response.bytes_stream();

        while let Some(chunk) = stream.next().await {
            let chunk = chunk?;
            std::io::Write::write_all(&mut file, &chunk)?;
            downloaded += chunk.len() as u64;

            let progress = (downloaded as f64 / total_size as f64) * 100.0;
            progress_callback(DownloadProgress {
                progress,
                bytes_downloaded: downloaded,
                total_bytes: total_size,
                status: "downloading".to_string(),
            });
        }

        progress_callback(DownloadProgress {
            progress: 100.0,
            bytes_downloaded: total_size,
            total_bytes: total_size,
            status: "complete".to_string(),
        });

        Ok(model_path)
    }
}
