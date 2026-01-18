use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::Arc;
use thiserror::Error;
use tokio::sync::RwLock;
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

#[derive(Error, Debug)]
pub enum TranscribeError {
    #[error("Model not loaded")]
    ModelNotLoaded,
    #[error("Failed to load model: {0}")]
    LoadError(String),
    #[error("Failed to transcribe: {0}")]
    TranscribeError(String),
    #[error("Invalid audio data: {0}")]
    InvalidAudio(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptSegment {
    pub text: String,
    pub start: f64,
    pub end: f64,
}

pub struct Transcriber {
    context: Arc<RwLock<Option<WhisperContext>>>,
}

impl Transcriber {
    pub fn new() -> Self {
        Self {
            context: Arc::new(RwLock::new(None)),
        }
    }

    pub async fn is_loaded(&self) -> bool {
        self.context.read().await.is_some()
    }

    pub async fn load_model(&self, model_path: &Path) -> Result<(), TranscribeError> {
        let path_str = model_path.to_string_lossy().to_string();

        let ctx = WhisperContext::new_with_params(&path_str, WhisperContextParameters::default())
            .map_err(|e| TranscribeError::LoadError(e.to_string()))?;

        let mut context = self.context.write().await;
        *context = Some(ctx);

        Ok(())
    }

    pub async fn transcribe(
        &self,
        audio_data: Vec<u8>,
        language: Option<String>,
    ) -> Result<Vec<TranscriptSegment>, TranscribeError> {
        let context = self.context.read().await;
        let ctx = context.as_ref().ok_or(TranscribeError::ModelNotLoaded)?;

        // Decode WAV to f32 samples
        let samples = decode_wav(&audio_data)?;

        // Setup whisper params
        let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
        params.set_translate(false);
        params.set_print_special(false);
        params.set_print_progress(false);
        params.set_print_realtime(false);
        params.set_print_timestamps(false);
        params.set_temperature(0.0);

        let lang = language.unwrap_or_else(|| "en".to_string());
        params.set_language(Some(&lang));

        // Create state and run transcription
        let mut state = ctx
            .create_state()
            .map_err(|e| TranscribeError::TranscribeError(e.to_string()))?;

        state
            .full(params, &samples)
            .map_err(|e| TranscribeError::TranscribeError(e.to_string()))?;

        // Extract segments
        let num_segments = state
            .full_n_segments()
            .map_err(|e| TranscribeError::TranscribeError(e.to_string()))?;

        let mut segments = Vec::new();

        for i in 0..num_segments {
            let text = state
                .full_get_segment_text(i)
                .map_err(|e| TranscribeError::TranscribeError(e.to_string()))?;

            let start = state
                .full_get_segment_t0(i)
                .map_err(|e| TranscribeError::TranscribeError(e.to_string()))?;

            let end = state
                .full_get_segment_t1(i)
                .map_err(|e| TranscribeError::TranscribeError(e.to_string()))?;

            segments.push(TranscriptSegment {
                text: text.trim().to_string(),
                start: start as f64 / 100.0, // Convert from centiseconds
                end: end as f64 / 100.0,
            });
        }

        Ok(segments)
    }
}

impl Default for Transcriber {
    fn default() -> Self {
        Self::new()
    }
}

fn decode_wav(audio_data: &[u8]) -> Result<Vec<f32>, TranscribeError> {
    let cursor = std::io::Cursor::new(audio_data);
    let reader = hound::WavReader::new(cursor)
        .map_err(|e| TranscribeError::InvalidAudio(e.to_string()))?;

    let spec = reader.spec();

    // Convert samples to f32
    let samples: Vec<f32> = match spec.sample_format {
        hound::SampleFormat::Int => {
            let max_value = (1 << (spec.bits_per_sample - 1)) as f32;
            reader
                .into_samples::<i32>()
                .filter_map(Result::ok)
                .map(|s| s as f32 / max_value)
                .collect()
        }
        hound::SampleFormat::Float => reader
            .into_samples::<f32>()
            .filter_map(Result::ok)
            .collect(),
    };

    // If stereo, convert to mono by averaging channels
    let samples = if spec.channels == 2 {
        samples
            .chunks(2)
            .map(|chunk| (chunk[0] + chunk.get(1).unwrap_or(&0.0)) / 2.0)
            .collect()
    } else {
        samples
    };

    Ok(samples)
}
