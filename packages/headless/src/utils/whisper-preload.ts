/**
 * Whisper Model Preload Manager
 *
 * Manages background model loading and caching via Web Worker.
 * Uses transformers.js from Hugging Face for browser-based transcription.
 */

export type WhisperModel =
  | "tiny"
  | "base"
  | "small"
  | "medium"
  | "distil-large-v3"
  | "distil-large-v2";

export interface PreloadState {
  isLoading: boolean;
  progress: number;
  status: string;
  error: string | null;
}

export interface TranscribeOptions {
  task?: "transcribe" | "translate";
  language?: string;
  chunk_length_s?: number;
  stride_length_s?: number;
}

export interface TranscribeSegment {
  text: string;
  start: number;
  end: number;
}

// Model mapping to Hugging Face model IDs
const MODEL_MAP: Record<WhisperModel, string> = {
  tiny: "Xenova/whisper-tiny",
  base: "Xenova/whisper-base",
  small: "Xenova/whisper-small",
  medium: "Xenova/whisper-medium",
  "distil-large-v3": "distil-whisper/distil-large-v3",
  "distil-large-v2": "distil-whisper/distil-large-v2",
};

// Singleton state
let worker: Worker | null = null;
let preloadPromise: Promise<boolean> | null = null;
let currentModel: WhisperModel | null = null;

const state: PreloadState = {
  isLoading: false,
  progress: 0,
  status: "",
  error: null,
};

// Cached snapshot for useSyncExternalStore (must return stable reference)
let cachedSnapshot: PreloadState = { ...state };

// Subscribers for state changes
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function updateState(updates: Partial<PreloadState>) {
  Object.assign(state, updates);
  // Create new snapshot reference only when state changes
  cachedSnapshot = { ...state };
  notifyListeners();
}

/**
 * Subscribe to preload state changes
 */
export function subscribeToPreloadState(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

/**
 * Get current preload state (returns stable reference for useSyncExternalStore)
 */
export function getPreloadState(): PreloadState {
  return cachedSnapshot;
}

/**
 * Check if model is preloaded
 */
export function isWhisperPreloaded(): boolean {
  return state.progress === 100 && !state.isLoading && !state.error;
}

/**
 * Create the worker with inline code
 */
function createWorker(): Worker {
  const workerCode = `
    let pipeline = null;
    let currentModelId = null;
    let isLoading = false;

    const LOG = '[WhisperWorker]';

    // Dynamic import of transformers.js from CDN
    async function getTransformers() {
      console.log(LOG, 'Importing transformers.js...');
      const module = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.3.3");
      console.log(LOG, 'Transformers.js imported successfully');
      return module;
    }

    self.onmessage = async (e) => {
      const { type, modelId, audio, options } = e.data;
      console.log(LOG, 'Received message:', type);

      if (type === "load") {
        if (pipeline) {
          console.log(LOG, 'Model already loaded');
          self.postMessage({ type: "loaded" });
          return;
        }

        if (isLoading) {
          console.log(LOG, 'Already loading, ignoring');
          return;
        }

        isLoading = true;

        try {
          self.postMessage({ type: "status", status: "Loading transformers.js..." });
          const { pipeline: createPipeline } = await getTransformers();

          self.postMessage({ type: "status", status: "Downloading model..." });
          console.log(LOG, 'Creating pipeline for model:', modelId);

          // Track file progress
          const fileProgress = {};
          let lastProgress = 0;

          pipeline = await createPipeline("automatic-speech-recognition", modelId, {
            progress_callback: (progress) => {
              if (progress.status === "progress" && progress.progress !== undefined) {
                const file = progress.file?.split('/').pop() || 'model';
                fileProgress[file] = progress.progress;

                // Calculate average progress across all files
                const values = Object.values(fileProgress);
                const avgProgress = Math.round(values.reduce((a, b) => a + b, 0) / values.length);

                if (avgProgress !== lastProgress) {
                  lastProgress = avgProgress;
                  self.postMessage({
                    type: "progress",
                    progress: avgProgress,
                    file: file,
                    status: 'Downloading ' + file + '...',
                  });
                }
              }
            },
          });

          console.log(LOG, 'Pipeline created successfully!');
          currentModelId = modelId;
          isLoading = false;
          self.postMessage({ type: "loaded" });
        } catch (error) {
          console.error(LOG, 'Load error:', error);
          isLoading = false;
          self.postMessage({ type: "error", error: error.message || String(error) });
        }
      }

      if (type === "transcribe") {
        if (!pipeline) {
          self.postMessage({ type: "error", error: "Model not loaded" });
          return;
        }

        try {
          self.postMessage({ type: "status", status: "Transcribing..." });
          console.log(LOG, 'Starting transcription...');

          // Audio is already converted to Float32Array by main thread
          const audioData = new Float32Array(audio);
          console.log(LOG, 'Audio samples:', audioData.length);

          const result = await pipeline(audioData, {
            task: options?.task || "transcribe",
            language: options?.language,
            chunk_length_s: options?.chunk_length_s || 30,
            stride_length_s: options?.stride_length_s || 5,
            return_timestamps: true,
          });

          console.log(LOG, 'Transcription complete:', result);

          // Format segments
          const segments = result.chunks?.map((chunk) => ({
            text: chunk.text.trim(),
            start: chunk.timestamp?.[0] || 0,
            end: chunk.timestamp?.[1] || 0,
          })) || [{ text: result.text?.trim() || "", start: 0, end: 0 }];

          self.postMessage({ type: "result", segments });
        } catch (error) {
          console.error(LOG, 'Transcription error:', error);
          self.postMessage({ type: "error", error: error.message || String(error) });
        }
      }
    };

    console.log(LOG, 'Worker initialized');
  `;

  const blob = new Blob([workerCode], { type: "application/javascript" });
  const url = URL.createObjectURL(blob);
  const w = new Worker(url, { type: "module" });
  URL.revokeObjectURL(url);
  return w;
}

/**
 * Get or create the worker instance
 */
function getWorker(): Worker {
  if (!worker) {
    worker = createWorker();
  }
  return worker;
}

/**
 * Preload the Whisper model in background
 */
export function preloadWhisperModel(model: WhisperModel = "small"): Promise<boolean> {
  // Return existing promise if already loading same model
  if (preloadPromise && currentModel === model) {
    return preloadPromise;
  }

  // Already loaded
  if (isWhisperPreloaded() && currentModel === model) {
    return Promise.resolve(true);
  }

  currentModel = model;
  const modelId = MODEL_MAP[model];

  updateState({
    isLoading: true,
    progress: 0,
    status: "Initializing...",
    error: null,
  });

  preloadPromise = new Promise((resolve) => {
    const w = getWorker();

    const handleMessage = (e: MessageEvent) => {
      const { type, progress, status, error, file } = e.data;

      switch (type) {
        case "progress":
          updateState({
            progress,
            status: file ? `Downloading ${file}...` : status || "Loading...",
          });
          break;

        case "status":
          updateState({ status });
          break;

        case "loaded":
          updateState({
            isLoading: false,
            progress: 100,
            status: "Ready",
          });
          w.removeEventListener("message", handleMessage);
          resolve(true);
          break;

        case "error":
          updateState({
            isLoading: false,
            error: error || "Unknown error",
            status: "Error",
          });
          w.removeEventListener("message", handleMessage);
          resolve(false);
          break;
      }
    };

    w.addEventListener("message", handleMessage);
    w.postMessage({ type: "load", modelId });
  });

  return preloadPromise;
}

/**
 * Convert audio ArrayBuffer to Float32Array at 16kHz for Whisper
 * Must run on main thread (OfflineAudioContext not available in workers)
 */
async function arrayBufferToFloat32(buffer: ArrayBuffer): Promise<Float32Array> {
  // OfflineAudioContext ONLY works on main thread
  // Use 1 channel, 1 sample (minimum), 16kHz - actual length determined by decodeAudioData
  const audioContext = new OfflineAudioContext(1, 1, 16000);

  // .slice(0) creates a copy to prevent detachment issues
  const audioBuffer = await audioContext.decodeAudioData(buffer.slice(0));
  const channelData = audioBuffer.getChannelData(0);

  // Resample to 16kHz if needed
  if (audioBuffer.sampleRate !== 16000) {
    const ratio = audioBuffer.sampleRate / 16000;
    const newLength = Math.round(channelData.length / ratio);
    const resampled = new Float32Array(newLength);

    for (let i = 0; i < newLength; i++) {
      const srcIndex = Math.round(i * ratio);
      const idx = Math.min(srcIndex, channelData.length - 1);
      resampled[i] = channelData[idx] ?? 0;
    }

    return resampled;
  }

  return channelData;
}

/**
 * Transcribe audio using the worker
 * @param audioData - Raw audio ArrayBuffer (webm, mp4, wav, etc.) or Float32Array PCM samples
 */
export async function transcribeWithWorker(
  audioData: ArrayBuffer | Float32Array,
  options?: TranscribeOptions
): Promise<TranscribeSegment[]> {
  // Ensure model is loaded
  if (!isWhisperPreloaded()) {
    const loaded = await preloadWhisperModel(currentModel || "small");
    if (!loaded) {
      throw new Error("Failed to load Whisper model");
    }
  }

  // Convert audio to Float32Array if needed (MUST happen on main thread)
  let float32Data: Float32Array;
  if (audioData instanceof Float32Array) {
    float32Data = audioData;
  } else {
    // Decode and convert raw audio (webm/mp4/wav) to Float32Array at 16kHz
    float32Data = await arrayBufferToFloat32(audioData);
  }

  const w = getWorker();

  return new Promise((resolve, reject) => {
    const handleMessage = (e: MessageEvent) => {
      const { type, segments, error } = e.data;

      if (type === "result") {
        w.removeEventListener("message", handleMessage);
        resolve(segments);
      }

      if (type === "error") {
        w.removeEventListener("message", handleMessage);
        reject(new Error(error));
      }
    };

    w.addEventListener("message", handleMessage);

    // Send Float32Array to worker (transfer the underlying buffer for zero-copy)
    w.postMessage(
      {
        type: "transcribe",
        audio: float32Data.buffer,  // ArrayBuffer (raw PCM)
        options,
      },
      [float32Data.buffer]  // Transfer list - zero copy!
    );
  });
}

/**
 * Preload model when browser is idle
 */
export function preloadWhisperOnIdle(model: WhisperModel = "small"): void {
  if (typeof window === "undefined") return;

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(
      () => {
        preloadWhisperModel(model);
      },
      { timeout: 5000 }
    );
  } else {
    // Fallback for Safari
    setTimeout(() => {
      preloadWhisperModel(model);
    }, 1000);
  }
}

/**
 * Terminate the worker and reset state
 */
export function terminateWhisperWorker(): void {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  preloadPromise = null;
  currentModel = null;
  updateState({
    isLoading: false,
    progress: 0,
    status: "",
    error: null,
  });
}
