/**
 * React Hook for Whisper Transcription
 *
 * High-level API for recording audio and transcribing with Whisper.
 * Handles microphone access, MediaRecorder, and audio processing.
 */

import { useCallback, useRef, useState } from "react";
import {
  preloadWhisperModel,
  transcribeWithWorker,
  isWhisperPreloaded,
  type WhisperModel,
  type TranscribeSegment,
} from "./whisper-preload";

export type { WhisperModel, TranscribeSegment };

export interface TranscriptSegment {
  text: string;
  start: number;
  end: number;
}

export interface TranscriptionResult {
  segments: TranscriptSegment[];
  text: string;
  duration: number;
}

export interface UseWhisperTranscriptionOptions {
  /** Whisper model to use */
  model?: WhisperModel;
  /** Custom transcription function (for desktop/Tauri apps) */
  transcribe?: (audioBlob: Blob, language?: string) => Promise<TranscriptSegment[]>;
  /** Callback for partial transcript during recording */
  onPartialTranscript?: (text: string) => void;
  /** Language for transcription */
  language?: string;
}

export interface UseWhisperTranscriptionReturn {
  /** Whether browser supports required APIs */
  isSupported: boolean;
  /** Whether model is currently loading */
  isModelLoading: boolean;
  /** Whether model is loaded and ready */
  isModelLoaded: boolean;
  /** Model load progress (0-100) */
  modelLoadProgress: number;
  /** Whether currently recording */
  isRecording: boolean;
  /** Whether processing/transcribing */
  isProcessing: boolean;
  /** Current error message */
  error: string | null;
  /** Partial transcript during recording */
  partialTranscript: string;
  /** Audio blob from last recording */
  audioBlob: Blob | null;
  /** Media stream (for visualizations) */
  stream: MediaStream | null;
  /** Load the model manually */
  loadModel: () => Promise<boolean>;
  /** Start recording */
  startRecording: () => Promise<void>;
  /** Stop recording and get transcription */
  stopRecording: () => Promise<TranscriptionResult | null>;
  /** Reset state */
  reset: () => void;
}

/**
 * Check if browser supports required APIs
 */
function checkBrowserSupport(): boolean {
  if (typeof window === "undefined") return false;

  return !!(
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof window.MediaRecorder !== "undefined" &&
    typeof window.AudioContext !== "undefined"
  );
}

export function useWhisperTranscription(
  options: UseWhisperTranscriptionOptions = {}
): UseWhisperTranscriptionReturn {
  const { model = "small", transcribe: customTranscribe, onPartialTranscript, language } = options;

  const [isModelLoading, setIsModelLoading] = useState(false);
  const [isModelLoaded, setIsModelLoaded] = useState(isWhisperPreloaded());
  const [modelLoadProgress, setModelLoadProgress] = useState(isWhisperPreloaded() ? 100 : 0);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partialTranscript, setPartialTranscript] = useState("");
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingStartTimeRef = useRef<number>(0);
  // For raw PCM capture (bypasses encoding issues)
  const audioContextRef = useRef<AudioContext | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);

  const isSupported = checkBrowserSupport();

  const loadModel = useCallback(async (): Promise<boolean> => {
    if (customTranscribe) {
      // Using custom transcription, no model to load
      setIsModelLoaded(true);
      setModelLoadProgress(100);
      return true;
    }

    if (isModelLoaded) return true;

    setIsModelLoading(true);
    setError(null);

    try {
      // Subscribe to progress updates
      const { subscribeToPreloadState, getPreloadState } = await import("./whisper-preload");

      const unsubscribe = subscribeToPreloadState(() => {
        const state = getPreloadState();
        setModelLoadProgress(state.progress);
        if (state.error) {
          setError(state.error);
        }
      });

      const success = await preloadWhisperModel(model);

      unsubscribe();

      setIsModelLoaded(success);
      setIsModelLoading(false);
      setModelLoadProgress(success ? 100 : 0);

      return success;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load model";
      setError(message);
      setIsModelLoading(false);
      return false;
    }
  }, [model, isModelLoaded, customTranscribe]);

  const startRecording = useCallback(async (): Promise<void> => {
    if (!isSupported) {
      setError("Browser does not support audio recording");
      return;
    }

    setError(null);
    setPartialTranscript("");
    chunksRef.current = [];

    try {
      // Request microphone access
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      setStream(mediaStream);

      // Create MediaRecorder for playback blob
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4";

      const recorder = new MediaRecorder(mediaStream, {
        mimeType,
        audioBitsPerSecond: 128000,
      });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onerror = (e) => {
        console.error("[useWhisperTranscription] MediaRecorder error:", e);
        setError("Recording error");
      };

      // Also capture raw PCM samples for Whisper (bypasses decoding issues)
      pcmChunksRef.current = [];
      // Use default sample rate (matches microphone) - we'll resample to 16kHz later
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(mediaStream);
      // ScriptProcessorNode is deprecated but widely supported; AudioWorklet requires separate file
      const scriptProcessor = audioContext.createScriptProcessor(4096, 1, 1);
      scriptProcessorRef.current = scriptProcessor;

      scriptProcessor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        // Copy the data (it gets reused)
        pcmChunksRef.current.push(new Float32Array(inputData));
      };

      source.connect(scriptProcessor);
      scriptProcessor.connect(audioContext.destination);

      mediaRecorderRef.current = recorder;
      recordingStartTimeRef.current = Date.now();

      recorder.start(1000); // Collect data every second
      setIsRecording(true);

      // Auto-load model if not using custom transcription
      if (!customTranscribe && !isModelLoaded) {
        loadModel();
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === "NotAllowedError"
            ? "Microphone access denied"
            : err.message
          : "Failed to start recording";
      setError(message);
    }
  }, [isSupported, isModelLoaded, loadModel, customTranscribe]);

  const stopRecording = useCallback(async (): Promise<TranscriptionResult | null> => {
    const recorder = mediaRecorderRef.current;
    const mediaStream = stream;

    if (!recorder || recorder.state === "inactive") {
      return null;
    }

    setIsRecording(false);
    setIsProcessing(true);

    // Get the sample rate before closing
    const sourceSampleRate = audioContextRef.current?.sampleRate || 48000;

    // Stop PCM capture first
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (audioContextRef.current) {
      await audioContextRef.current.close();
      audioContextRef.current = null;
    }

    // Combine PCM chunks into single Float32Array
    const pcmChunks = pcmChunksRef.current;
    const totalLength = pcmChunks.reduce((sum, chunk) => sum + chunk.length, 0);
    let pcmData = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of pcmChunks) {
      pcmData.set(chunk, offset);
      offset += chunk.length;
    }
    pcmChunksRef.current = [];

    // Resample to 16kHz if needed (Whisper expects 16kHz)
    if (sourceSampleRate !== 16000) {
      const ratio = sourceSampleRate / 16000;
      const newLength = Math.round(pcmData.length / ratio);
      const resampled = new Float32Array(newLength);
      for (let i = 0; i < newLength; i++) {
        const srcIndex = Math.min(Math.round(i * ratio), pcmData.length - 1);
        resampled[i] = pcmData[srcIndex] ?? 0;
      }
      pcmData = resampled;
    }

    // Stop recorder and wait for final data
    return new Promise((resolve) => {
      recorder.onstop = async () => {
        // Stop all tracks
        if (mediaStream) {
          for (const track of mediaStream.getTracks()) {
            track.stop();
          }
        }
        setStream(null);

        // Create blob from chunks (for audio player)
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
        setAudioBlob(blob);

        const duration = (Date.now() - recordingStartTimeRef.current) / 1000;

        try {
          let segments: TranscriptSegment[];

          if (customTranscribe) {
            // Use custom transcription function
            segments = await customTranscribe(blob, language);
          } else {
            // Use raw PCM data directly (bypasses decoding issues)
            const workerSegments = await transcribeWithWorker(pcmData, {
              task: "transcribe",
              language: language === "auto" ? undefined : language,
            });

            segments = workerSegments.map((seg) => ({
              text: seg.text,
              start: seg.start,
              end: seg.end,
            }));
          }

          const text = segments.map((s) => s.text).join(" ");

          setIsProcessing(false);
          resolve({ segments, text, duration });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Transcription failed";
          setError(message);
          setIsProcessing(false);
          resolve(null);
        }
      };

      recorder.stop();
    });
  }, [stream, customTranscribe, language]);

  const reset = useCallback(() => {
    // Stop any active recording
    if (mediaRecorderRef.current?.state !== "inactive") {
      mediaRecorderRef.current?.stop();
    }

    // Clean up PCM capture
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    pcmChunksRef.current = [];

    // Stop media stream
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }

    setIsRecording(false);
    setIsProcessing(false);
    setError(null);
    setPartialTranscript("");
    setAudioBlob(null);
    setStream(null);
    chunksRef.current = [];
    mediaRecorderRef.current = null;
  }, [stream]);

  return {
    isSupported,
    isModelLoading,
    isModelLoaded,
    modelLoadProgress,
    isRecording,
    isProcessing,
    error,
    partialTranscript,
    audioBlob,
    stream,
    loadModel,
    startRecording,
    stopRecording,
    reset,
  };
}
