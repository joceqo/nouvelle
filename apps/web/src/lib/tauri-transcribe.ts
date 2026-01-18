import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

// Types
export interface TranscriptSegment {
  text: string;
  start: number;
  end: number;
}

export interface ModelStatus {
  isDownloaded: boolean;
  modelPath: string | null;
  modelSize: number;
  modelName: string;
}

export interface DownloadProgress {
  progress: number;
  bytesDownloaded: number;
  totalBytes: number;
  status: string;
}

// Convert any audio blob to WAV (whisper.cpp requires WAV format)
async function convertToWav(audioBlob: Blob): Promise<Blob> {
  const audioContext = new AudioContext({ sampleRate: 16000 });
  const arrayBuffer = await audioBlob.arrayBuffer();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

  // Resample to 16kHz mono
  const offlineContext = new OfflineAudioContext(
    1,
    Math.ceil(audioBuffer.duration * 16000),
    16000
  );
  const source = offlineContext.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineContext.destination);
  source.start();

  const rendered = await offlineContext.startRendering();
  const samples = rendered.getChannelData(0);

  await audioContext.close();
  return new Blob([encodeWav(samples, 16000)], { type: 'audio/wav' });
}

function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  // WAV header
  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  // Convert to 16-bit PCM
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return buffer;
}

// API Functions

/**
 * Get the current model status
 */
export async function getModelStatus(): Promise<ModelStatus> {
  return invoke('get_model_status');
}

/**
 * Download a Whisper model
 * @param model - Model name: 'tiny', 'base', 'small', 'medium', 'large-v3'
 * @param onProgress - Progress callback
 */
export async function downloadModel(
  model = 'medium',
  onProgress?: (progress: DownloadProgress) => void
): Promise<void> {
  let unlisten: UnlistenFn | undefined;

  if (onProgress) {
    unlisten = await listen<DownloadProgress>(
      'model-download-progress',
      (event) => {
        onProgress(event.payload);
      }
    );
  }

  try {
    await invoke('download_model', { model });
  } finally {
    unlisten?.();
  }
}

/**
 * Transcribe audio using Whisper via Tauri
 * @param audioBlob - Audio blob (any format supported by Web Audio API)
 * @param language - Optional language code (e.g., 'en', 'fr', 'es')
 */
export async function transcribeWithWhisperCpp(
  audioBlob: Blob,
  language?: string
): Promise<TranscriptSegment[]> {
  // Convert to WAV format
  const wavBlob = await convertToWav(audioBlob);
  const arrayBuffer = await wavBlob.arrayBuffer();
  const audioData = Array.from(new Uint8Array(arrayBuffer));

  return invoke('transcribe_audio', { audioData, language });
}

/**
 * Create a transcriber function for use with TranscriptionCapture extension
 */
export function createTauriTranscriber() {
  return async (audioBlob: Blob, language?: string) => {
    return transcribeWithWhisperCpp(audioBlob, language);
  };
}

/**
 * Check if running in Tauri environment
 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Get transcription backend info for debugging
 */
export function getTranscriptionBackend(): { type: 'tauri' | 'browser'; model: string } {
  if (isTauri()) {
    return { type: 'tauri', model: 'medium (~1.5GB, native)' };
  }
  return { type: 'browser', model: 'small (~466MB, WASM)' };
}
