import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  useWhisperTranscription,
  type TranscriptSegment,
  type WhisperModel,
} from "../utils/use-whisper-transcription";
import { captureBeReal, isMediaCaptureSupported } from "../utils/media-capture";
import {
  subscribeToPreloadState,
  getPreloadState,
  transcribeWithWorker,
  type PreloadState,
} from "../utils/whisper-preload";

// Hook to use shared preload state
function usePreloadState(): PreloadState {
  return useSyncExternalStore(
    subscribeToPreloadState,
    getPreloadState,
    getPreloadState
  );
}

const LOG_PREFIX = "[TranscriptionCapture]";

// Model sizes for display (all multilingual)
const MODEL_SIZES: Record<string, string> = {
  tiny: "~75MB",
  base: "~142MB",
  small: "~466MB",
  medium: "~1.5GB",
  "distil-large-v3": "~750MB",
  "distil-large-v2": "~750MB",
};

// Supported languages for transcription
const SUPPORTED_LANGUAGES: { code: string; name: string }[] = [
  { code: "auto", name: "Auto-detect" },
  { code: "english", name: "English" },
  { code: "french", name: "French" },
  { code: "spanish", name: "Spanish" },
  { code: "german", name: "German" },
  { code: "italian", name: "Italian" },
  { code: "portuguese", name: "Portuguese" },
  { code: "dutch", name: "Dutch" },
  { code: "russian", name: "Russian" },
  { code: "chinese", name: "Chinese" },
  { code: "japanese", name: "Japanese" },
  { code: "korean", name: "Korean" },
  { code: "arabic", name: "Arabic" },
  { code: "hindi", name: "Hindi" },
];

type RecordingState = "idle" | "recording" | "processing" | "complete";

export function TranscriptionCaptureComponent({
  node,
  updateAttributes,
  extension,
}: NodeViewProps) {
  const attrs = node.attrs as {
    transcript: string;
    audioData: string | null;
    screenCapture: string | null;
    webcamCapture: string | null;
    recordingState: RecordingState;
    capturedAt: number | null;
    "data-whisper-model"?: WhisperModel;
  };

  const { transcript, audioData, screenCapture, webcamCapture, recordingState, capturedAt } = attrs;

  const [isCapturing, setIsCapturing] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("auto");
  const [copySuccess, setCopySuccess] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const renderCountRef = useRef(0);
  renderCountRef.current++;

  // Get whisper model from data attribute or default (small multilingual ~466MB)
  const whisperModel = attrs["data-whisper-model"] || "small";

  // Get custom transcribe callback from extension options (for desktop apps / custom APIs)
  const customTranscribe = extension?.options?.transcribe as
    | ((audioBlob: Blob, language?: string) => Promise<TranscriptSegment[]>)
    | undefined;

  // Get global preload state
  const preloadState = usePreloadState();

  const whisper = useWhisperTranscription({
    model: whisperModel,
    transcribe: customTranscribe,
    onPartialTranscript: () => {
      // Optionally update UI with partial transcript during recording
    },
  });

  // Parse transcript JSON
  const segments: TranscriptSegment[] = transcript ? JSON.parse(transcript) : [];

  // Handle start recording
  const handleStartRecording = useCallback(async () => {
    updateAttributes({ recordingState: "recording" });
    await whisper.startRecording();
  }, [updateAttributes, whisper]);

  // Handle BeReal capture
  const handleCapture = useCallback(async () => {
    if (isCapturing) return;

    setIsCapturing(true);
    try {
      const captures = await captureBeReal({
        quality: 0.8,
        maxWidth: 1920,
      });

      updateAttributes({
        screenCapture: captures.screen,
        webcamCapture: captures.webcam,
        capturedAt: captures.timestamp,
      });
    } catch (err) {
      console.error(LOG_PREFIX, "Capture failed:", err);
    } finally {
      setIsCapturing(false);
    }
  }, [isCapturing, updateAttributes]);

  // Handle stop recording - audio is saved by effect when blob becomes available
  const handleStopRecording = useCallback(async () => {
    updateAttributes({ recordingState: "processing" });

    const result = await whisper.stopRecording();

    if (result) {
      updateAttributes({
        transcript: JSON.stringify(result.segments),
        recordingState: "complete",
      });
    } else {
      updateAttributes({ recordingState: "idle" });
    }
  }, [updateAttributes, whisper]);

  // Handle delete node
  const handleDelete = useCallback(() => {
    whisper.reset();
    updateAttributes({
      transcript: "[]",
      audioData: null,
      screenCapture: null,
      webcamCapture: null,
      recordingState: "idle",
      capturedAt: null,
    });
  }, [updateAttributes, whisper]);

  // Handle retry transcription with optional language
  const handleRetryTranscription = useCallback(
    async (language?: string) => {
      if (!audioData || isRetrying) return;

      const langToUse = language ?? selectedLanguage;

      setIsRetrying(true);

      try {
        // Convert base64 data URL back to Blob
        const response = await fetch(audioData);
        const audioBlob = await response.blob();

        let newSegments: TranscriptSegment[];

        if (customTranscribe) {
          newSegments = await customTranscribe(audioBlob, langToUse);
        } else {
          // Load model if not already loaded
          if (!whisper.isModelLoaded) {
            const loaded = await whisper.loadModel();
            if (!loaded) {
              console.error(LOG_PREFIX, "Failed to load model for retry");
              return;
            }
          }

          const arrayBuffer = await audioBlob.arrayBuffer();
          const workerSegments = await transcribeWithWorker(arrayBuffer, {
            task: "transcribe",
            language: langToUse === "auto" ? undefined : langToUse,
          });

          newSegments = workerSegments.map((seg) => ({
            text: seg.text,
            start: seg.start,
            end: seg.end,
          }));
        }

        updateAttributes({
          transcript: JSON.stringify(newSegments),
        });
      } catch (err) {
        console.error(LOG_PREFIX, "Retry transcription failed:", err);
      } finally {
        setIsRetrying(false);
      }
    },
    [audioData, isRetrying, selectedLanguage, whisper, updateAttributes, customTranscribe]
  );

  // Handle language change
  const handleLanguageChange = useCallback(
    (newLanguage: string) => {
      setSelectedLanguage(newLanguage);
      if (audioData && recordingState === "complete") {
        handleRetryTranscription(newLanguage);
      }
    },
    [audioData, recordingState, handleRetryTranscription]
  );

  // Handle copy transcript
  const handleCopyTranscript = useCallback(async () => {
    const text = segments.map((s) => s.text).join(" ");
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error(LOG_PREFIX, "Failed to copy:", err);
    }
  }, [segments]);

  // Save audio data immediately when blob becomes available
  useEffect(() => {
    if (whisper.audioBlob && !audioData && recordingState === "processing") {
      blobToBase64(whisper.audioBlob).then((base64) => {
        if (base64) {
          updateAttributes({ audioData: base64 });
        }
      });
    }
  }, [whisper.audioBlob, audioData, recordingState, updateAttributes]);

  // Check browser support
  const isSupported = whisper.isSupported && isMediaCaptureSupported();

  return (
    <NodeViewWrapper className="transcription-capture-wrapper my-4" data-drag-handle="">
      <div className="transcription-capture-content rounded-xl border border-[hsl(var(--ouro-border))] bg-[hsl(var(--ouro-background))] shadow-sm">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[hsl(var(--ouro-border-subtle))] px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[hsl(var(--ouro-recording))] text-[hsl(var(--ouro-recording-foreground))] shadow-sm">
              <MicIcon className="h-3.5 w-3.5" />
            </div>
            <span className="text-sm font-medium text-[hsl(var(--ouro-foreground))]">
              Voice Memo
            </span>
          </div>
          {recordingState === "complete" && (
            <button
              type="button"
              onClick={handleDelete}
              className="rounded-lg p-1.5 text-[hsl(var(--ouro-muted-foreground))] transition hover:bg-[hsl(var(--ouro-accent))] hover:text-[hsl(var(--ouro-accent-foreground))]"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="p-4">
          {/* Not Supported Warning */}
          {!isSupported && (
            <div className="flex items-start gap-3 rounded-lg bg-[hsl(var(--ouro-warning-muted))] p-3">
              <div className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[hsl(var(--ouro-warning)/0.2)]">
                <span className="text-xs">!</span>
              </div>
              <div className="text-sm text-[hsl(var(--ouro-warning))]">
                <span className="font-medium">Browser not supported.</span>{" "}
                {!whisper.isSupported
                  ? "Microphone access not available. Try Chrome, Edge, or Safari."
                  : "Screen/camera capture not available."}
              </div>
            </div>
          )}

          {/* Model Preload Banner */}
          {isSupported && recordingState === "idle" && (
            <div className="mb-4 overflow-hidden rounded-lg bg-[hsl(var(--ouro-info-muted))]">
              <div className="flex items-center justify-between px-3 py-2.5">
                <div className="flex items-center gap-2 text-sm text-[hsl(var(--ouro-info))]">
                  {customTranscribe ? (
                    <>
                      <CheckIcon className="h-4 w-4 text-[hsl(var(--ouro-success))]" />
                      <span>Custom transcription</span>
                    </>
                  ) : whisper.isModelLoaded || preloadState.progress === 100 ? (
                    <>
                      <CheckIcon className="h-4 w-4 text-[hsl(var(--ouro-success))]" />
                      <span>Whisper {whisperModel} ready</span>
                    </>
                  ) : preloadState.isLoading || whisper.isModelLoading ? (
                    <>
                      <CloudIcon className="h-4 w-4" />
                      <span>{preloadState.status || "Loading..."}</span>
                    </>
                  ) : (
                    <>
                      <CloudIcon className="h-4 w-4" />
                      <span>
                        Whisper {whisperModel} ({MODEL_SIZES[whisperModel] || "~1GB"})
                      </span>
                    </>
                  )}
                </div>
                {!customTranscribe &&
                  !preloadState.isLoading &&
                  !whisper.isModelLoading &&
                  !whisper.isModelLoaded &&
                  preloadState.progress !== 100 && (
                    <button
                      type="button"
                      onClick={() => whisper.loadModel()}
                      className="rounded-md bg-[hsl(var(--ouro-info))] px-3 py-1 text-xs font-medium text-[hsl(var(--ouro-info-foreground))] shadow-sm transition hover:opacity-90"
                    >
                      Preload
                    </button>
                  )}
                {(preloadState.isLoading || whisper.isModelLoading) && (
                  <span className="text-xs font-medium tabular-nums text-[hsl(var(--ouro-info))]">
                    {preloadState.progress || whisper.modelLoadProgress}%
                  </span>
                )}
                {(customTranscribe || whisper.isModelLoaded || preloadState.progress === 100) &&
                  !preloadState.isLoading &&
                  !whisper.isModelLoading && (
                    <span className="text-xs font-medium text-[hsl(var(--ouro-success))]">
                      Ready
                    </span>
                  )}
              </div>
              {/* Progress bar */}
              {(preloadState.isLoading || whisper.isModelLoading) && (
                <div className="h-1 w-full bg-[hsl(var(--ouro-info)/0.2)]">
                  <div
                    className="h-full bg-[hsl(var(--ouro-info))] transition-all duration-300"
                    style={{ width: `${preloadState.progress || whisper.modelLoadProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Idle State */}
          {isSupported && recordingState === "idle" && (
            <div className="flex flex-col items-center gap-4 py-6">
              <button
                type="button"
                onClick={handleStartRecording}
                disabled={whisper.isModelLoading}
                className="group relative flex h-16 w-16 items-center justify-center rounded-full bg-[hsl(var(--ouro-recording))] text-[hsl(var(--ouro-recording-foreground))] shadow-lg transition-all hover:scale-105 hover:shadow-xl disabled:opacity-50 disabled:hover:scale-100"
              >
                <MicIcon className="h-7 w-7" />
                <span className="absolute inset-0 rounded-full bg-white/20 opacity-0 transition group-hover:opacity-100" />
              </button>
              <div className="text-center">
                <div className="text-sm font-medium text-[hsl(var(--ouro-foreground))]">
                  {whisper.isModelLoading ? "Loading model..." : "Tap to record"}
                </div>
                {!customTranscribe && !whisper.isModelLoaded && !whisper.isModelLoading && (
                  <div className="mt-1 text-xs text-[hsl(var(--ouro-muted-foreground))]">
                    Model will download on first use
                  </div>
                )}
              </div>
              {whisper.isModelLoading && (
                <div className="flex w-full max-w-xs flex-col items-center gap-2">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--ouro-muted))]">
                    <div
                      className="h-full rounded-full bg-[hsl(var(--ouro-info))] transition-all"
                      style={{ width: `${whisper.modelLoadProgress}%` }}
                    />
                  </div>
                  <div className="text-xs text-[hsl(var(--ouro-muted-foreground))]">
                    Downloading... {whisper.modelLoadProgress}%
                  </div>
                </div>
              )}
              {whisper.error && (
                <div className="rounded-lg bg-[hsl(var(--ouro-destructive)/0.1)] px-3 py-2 text-sm text-[hsl(var(--ouro-destructive))]">
                  {whisper.error}
                </div>
              )}
            </div>
          )}

          {/* Recording State */}
          {recordingState === "recording" && (
            <RecordingStateUI
              whisper={whisper}
              handleCapture={handleCapture}
              handleStopRecording={handleStopRecording}
              isCapturing={isCapturing}
              screenCapture={screenCapture}
              webcamCapture={webcamCapture}
            />
          )}

          {/* Audio Player - shared between processing and complete states */}
          {(recordingState === "processing" || recordingState === "complete") && audioData && (
            <AudioPlayer audioData={audioData} audioRef={audioRef} />
          )}

          {/* Processing State */}
          {recordingState === "processing" && (
            <div className="flex items-center justify-center gap-3 py-4">
              <div className="relative h-5 w-5">
                <div className="absolute inset-0 animate-spin rounded-full border-2 border-[hsl(var(--ouro-border))] border-t-[hsl(var(--ouro-info))]" />
              </div>
              <div className="text-sm text-[hsl(var(--ouro-muted-foreground))]">Transcribing...</div>
            </div>
          )}

          {/* Complete State */}
          {recordingState === "complete" && (
            <div className="flex flex-col gap-4">
              {/* BeReal Captures */}
              {(screenCapture || webcamCapture) && (
                <div className="grid grid-cols-2 gap-3">
                  {screenCapture && (
                    <div className="overflow-hidden rounded-lg border border-[hsl(var(--ouro-border))]">
                      <img src={screenCapture} alt="Screen capture" className="w-full" />
                    </div>
                  )}
                  {webcamCapture && (
                    <div className="overflow-hidden rounded-lg border border-[hsl(var(--ouro-border))]">
                      <img src={webcamCapture} alt="Webcam capture" className="w-full" />
                    </div>
                  )}
                </div>
              )}

              {/* Capture timestamp */}
              {capturedAt && (
                <div className="text-xs text-[hsl(var(--ouro-muted-foreground))]">
                  {new Date(capturedAt).toLocaleString()}
                </div>
              )}

              {/* Language selector and actions */}
              <div className="flex items-center justify-between gap-2 mt-2">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-[hsl(var(--ouro-muted-foreground))]">Language:</label>
                  <select
                    value={selectedLanguage}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    disabled={isRetrying}
                    className="rounded-md border border-[hsl(var(--ouro-border))] bg-[hsl(var(--ouro-background))] px-2 py-1 text-xs text-[hsl(var(--ouro-foreground))] shadow-sm focus:border-[hsl(var(--ouro-info))] focus:outline-none focus:ring-1 focus:ring-[hsl(var(--ouro-info))] disabled:opacity-50"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name}
                      </option>
                    ))}
                  </select>
                  {isRetrying && (
                    <span className="flex items-center gap-1 text-xs text-[hsl(var(--ouro-info))]">
                      <RefreshIcon className="h-3 w-3 animate-spin" />
                      Transcribing...
                    </span>
                  )}
                </div>
                {segments.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyTranscript}
                    className="flex items-center gap-1.5 rounded-md border border-[hsl(var(--ouro-border))] bg-[hsl(var(--ouro-background))] px-2 py-1 text-xs text-[hsl(var(--ouro-foreground))] transition hover:bg-[hsl(var(--ouro-accent))]"
                  >
                    {copySuccess ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5 text-[hsl(var(--ouro-success))]" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Transcript */}
              {segments.length > 0 && (
                <div className="rounded-lg border border-[hsl(var(--ouro-border-subtle))] bg-[hsl(var(--ouro-background))] p-4">
                  <div className="space-y-2 text-sm leading-relaxed text-[hsl(var(--ouro-foreground))]">
                    {segments.map((segment, i) => (
                      <p key={i}>{segment.text}</p>
                    ))}
                  </div>
                </div>
              )}

              {/* No transcript */}
              {segments.length === 0 && (
                <div className="rounded-lg border border-[hsl(var(--ouro-border-subtle))] bg-[hsl(var(--ouro-muted))] p-4">
                  <div className="flex flex-col items-center gap-3">
                    <div className="text-sm text-[hsl(var(--ouro-muted-foreground))]">No transcript available</div>
                    <button
                      type="button"
                      onClick={() => handleRetryTranscription()}
                      disabled={isRetrying || !audioData}
                      className="flex items-center gap-2 rounded-lg bg-[hsl(var(--ouro-primary))] px-4 py-2 text-sm font-medium text-[hsl(var(--ouro-primary-foreground))] transition hover:opacity-90 disabled:opacity-50"
                    >
                      <RefreshIcon className={`h-4 w-4 ${isRetrying ? "animate-spin" : ""}`} />
                      {isRetrying ? "Retrying..." : "Retry"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </NodeViewWrapper>
  );
}

// Utility to convert Blob to base64
async function blobToBase64(blob: Blob | null): Promise<string | null> {
  if (!blob) return null;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// Icon components
function MicIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
      />
    </svg>
  );
}

function CameraIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
      />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
}

function StopIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24">
      <rect x="6" y="6" width="12" height="12" rx="1" />
    </svg>
  );
}

function TrashIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
      />
    </svg>
  );
}

function CloudIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
      />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function RefreshIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </svg>
  );
}

function CopyIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
      />
    </svg>
  );
}

// Scrolling waveform visualization component
function ScrollingWaveform({
  amplitude,
  color = "#ef4444",
  height = 32,
  width = 200,
  barWidth = 3,
  gap = 2,
  minBarHeight = 4,
  maxBarHeight,
}: {
  amplitude: number;
  color?: string;
  height?: number;
  width?: number;
  barWidth?: number;
  gap?: number;
  minBarHeight?: number;
  maxBarHeight?: number;
}) {
  const resolvedMaxBarHeight = maxBarHeight ?? height - 4;
  const maxBars = Math.floor(width / (barWidth + gap));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const amplitudesRef = useRef<number[]>([]);
  const amplitudeRef = useRef(amplitude);
  const dprRef = useRef(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);

  amplitudeRef.current = amplitude;

  // Setup canvas with HiDPI support
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    dprRef.current = dpr;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
    }
  }, [width, height]);

  // Animation loop
  useEffect(() => {
    amplitudesRef.current = [];
    let animationId: number;

    const draw = () => {
      const amp = amplitudeRef.current;
      const linear = amp < 10 ? 0 : Math.min((amp - 10) / 60, 1);
      const normalized = Math.pow(linear, 0.6);

      amplitudesRef.current.push(normalized);
      if (amplitudesRef.current.length > maxBars) {
        amplitudesRef.current = amplitudesRef.current.slice(-maxBars);
      }

      const canvas = canvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, width, height);

      const amplitudes = amplitudesRef.current;
      const startX = width - amplitudes.length * (barWidth + gap);

      ctx.fillStyle = color;
      amplitudes.forEach((a, index) => {
        const barHeight = minBarHeight + a * (resolvedMaxBarHeight - minBarHeight);
        const x = startX + index * (barWidth + gap);
        const y = (height - barHeight) / 2;

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        ctx.fill();
      });

      animationId = requestAnimationFrame(draw);
    };

    const interval = setInterval(() => {
      cancelAnimationFrame(animationId);
      draw();
    }, 33);

    return () => {
      clearInterval(interval);
      cancelAnimationFrame(animationId);
    };
  }, [color, height, width, barWidth, gap, minBarHeight, resolvedMaxBarHeight, maxBars]);

  return (
    <div
      className="relative overflow-hidden rounded-xl bg-[hsl(var(--ouro-muted))]"
      style={{ width, height, minWidth: width, minHeight: height }}
    >
      <canvas ref={canvasRef} style={{ width, height }} />
      <div
        className="pointer-events-none absolute left-0 top-0 h-full w-6"
        style={{ background: "linear-gradient(to right, hsl(var(--ouro-muted)), transparent)" }}
      />
      <div
        className="pointer-events-none absolute right-0 top-0 h-full w-6"
        style={{ background: "linear-gradient(to left, hsl(var(--ouro-muted)), transparent)" }}
      />
    </div>
  );
}

// Recording state UI component
function RecordingStateUI({
  whisper,
  handleCapture,
  handleStopRecording,
  isCapturing,
  screenCapture,
  webcamCapture,
}: {
  whisper: ReturnType<typeof useWhisperTranscription>;
  handleCapture: () => void;
  handleStopRecording: () => void;
  isCapturing: boolean;
  screenCapture: string | null;
  webcamCapture: string | null;
}) {
  const amplitude = useAudioAmplitude(whisper.stream);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-4 py-4">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[hsl(var(--ouro-recording)/0.7)] opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[hsl(var(--ouro-recording))]" />
          </span>
          <span className="text-sm font-medium text-[hsl(var(--ouro-recording))]">Recording</span>
        </div>
        <ScrollingWaveform
          amplitude={amplitude}
          color="hsl(var(--ouro-recording))"
          height={48}
          width={300}
          barWidth={3}
          gap={2}
          minBarHeight={4}
        />
      </div>

      {whisper.partialTranscript && (
        <div className="rounded-lg border border-[hsl(var(--ouro-border-subtle))] bg-[hsl(var(--ouro-background))] p-3 text-sm italic text-[hsl(var(--ouro-muted-foreground))]">
          {whisper.partialTranscript}
        </div>
      )}

      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleCapture}
          disabled={isCapturing}
          className="flex items-center gap-2 rounded-lg border border-[hsl(var(--ouro-border))] bg-[hsl(var(--ouro-background))] px-4 py-2 text-sm font-medium text-[hsl(var(--ouro-foreground))] shadow-sm transition hover:bg-[hsl(var(--ouro-accent))] disabled:opacity-50"
        >
          <CameraIcon className="h-4 w-4" />
          {isCapturing ? "Capturing..." : "Capture"}
        </button>
        <button
          type="button"
          onClick={handleStopRecording}
          className="flex items-center gap-2 rounded-lg bg-[hsl(var(--ouro-primary))] px-4 py-2 text-sm font-medium text-[hsl(var(--ouro-primary-foreground))] shadow-sm transition hover:opacity-90"
        >
          <StopIcon className="h-4 w-4" />
          Stop
        </button>
      </div>

      {(screenCapture || webcamCapture) && (
        <div className="mt-1 grid grid-cols-2 gap-2">
          {screenCapture && (
            <div className="overflow-hidden rounded-lg border border-[hsl(var(--ouro-border))]">
              <img src={screenCapture} alt="Screen capture" className="h-20 w-full object-cover" />
            </div>
          )}
          {webcamCapture && (
            <div className="overflow-hidden rounded-lg border border-[hsl(var(--ouro-border))]">
              <img src={webcamCapture} alt="Webcam capture" className="h-20 w-full object-cover" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Hook to get real-time audio amplitude
function useAudioAmplitude(stream: MediaStream | null): number {
  const [amplitude, setAmplitude] = useState(0);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (!stream) {
      setAmplitude(0);
      return;
    }

    const audioContext = new AudioContext();
    audioContextRef.current = audioContext;

    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    analyserRef.current = analyser;

    const source = audioContext.createMediaStreamSource(stream);
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    let animationId: number;

    const updateAmplitude = () => {
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i] ?? 0;
      }
      const avg = sum / dataArray.length;
      setAmplitude((avg / 255) * 100);
      animationId = requestAnimationFrame(updateAmplitude);
    };

    updateAmplitude();

    return () => {
      cancelAnimationFrame(animationId);
      source.disconnect();
      analyser.disconnect();
      audioContext.close();
    };
  }, [stream]);

  return amplitude;
}

// Audio player component with waveform
function AudioPlayer({
  audioData,
  audioRef,
}: {
  audioData: string;
  audioRef: React.RefObject<HTMLAudioElement | null>;
}) {
  const [waveformData, setWaveformData] = useState<number[]>([]);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const internalAudioRef = useRef<HTMLAudioElement>(null);
  const waveformRef = useRef<HTMLDivElement>(null);

  const actualAudioRef = audioRef.current ? audioRef : internalAudioRef;

  const audioDataHashRef = useRef<string | null>(null);
  const hasGeneratedWaveformRef = useRef(false);

  // Generate waveform
  useEffect(() => {
    if (audioDataHashRef.current === audioData && hasGeneratedWaveformRef.current) {
      return;
    }
    audioDataHashRef.current = audioData;
    hasGeneratedWaveformRef.current = false;

    let cancelled = false;

    const generateWaveform = async () => {
      try {
        const response = await fetch(audioData);
        const arrayBuffer = await response.arrayBuffer();
        const audioContext = new AudioContext();
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

        if (cancelled) {
          await audioContext.close();
          return;
        }

        setDuration(audioBuffer.duration);

        const channelData = audioBuffer.getChannelData(0);
        const samples = 100;
        const blockSize = Math.floor(channelData.length / samples);
        const waveform: number[] = [];

        for (let i = 0; i < samples; i++) {
          let sum = 0;
          for (let j = 0; j < blockSize; j++) {
            sum += Math.abs(channelData[i * blockSize + j] || 0);
          }
          waveform.push(sum / blockSize);
        }

        const max = Math.max(...waveform, 0.01);
        const normalized = waveform.map((v) => v / max);
        setWaveformData(normalized);

        await audioContext.close();
        hasGeneratedWaveformRef.current = true;
      } catch (err) {
        console.error("[AudioPlayer] Waveform error:", err);
      }
    };

    generateWaveform();

    return () => {
      cancelled = true;
    };
  }, [audioData]);

  // Track playback
  useEffect(() => {
    const audio = actualAudioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleEnded = () => setIsPlaying(false);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleLoadedMetadata = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);

    if (audio.duration && Number.isFinite(audio.duration)) {
      setDuration(audio.duration);
    }

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
    };
  }, [actualAudioRef, audioData]);

  const togglePlay = useCallback(async () => {
    const audio = actualAudioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
    } else {
      try {
        await audio.play();
      } catch (err) {
        console.error("[AudioPlayer] Play error:", err);
        // Safari fallback
        if (audioData?.startsWith("data:")) {
          try {
            const response = await fetch(audioData);
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            audio.src = blobUrl;
            await audio.play();
            audio.addEventListener("ended", () => URL.revokeObjectURL(blobUrl), { once: true });
          } catch (fallbackErr) {
            console.error("[AudioPlayer] Blob fallback failed:", fallbackErr);
          }
        }
      }
    }
  }, [actualAudioRef, isPlaying, audioData]);

  const handleWaveformClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const audio = actualAudioRef.current;
      const container = waveformRef.current;
      if (!audio || !container || duration === 0) return;

      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const percent = x / rect.width;
      audio.currentTime = percent * duration;
    },
    [actualAudioRef, duration]
  );

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${String(secs).padStart(2, "0")}`;
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="rounded-lg border border-[hsl(var(--ouro-border-subtle))] bg-[hsl(var(--ouro-muted))] p-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          disabled={!audioData}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[hsl(var(--ouro-primary))] text-[hsl(var(--ouro-primary-foreground))] shadow-sm transition hover:opacity-90 disabled:opacity-50"
        >
          {isPlaying ? (
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg className="ml-0.5 h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>

        <div
          ref={waveformRef}
          onClick={handleWaveformClick}
          className="relative flex h-10 flex-1 cursor-pointer items-end gap-[1px] overflow-hidden rounded-md bg-[hsl(var(--ouro-border))] px-1"
        >
          {waveformData.length > 0 ? (
            waveformData.map((amp, i) => {
              const isPlayed = i / waveformData.length < progress;
              const barHeight = Math.max(amp * 32, 3);
              return (
                <div
                  key={i}
                  className={`min-w-[2px] flex-1 rounded-full transition-colors ${
                    isPlayed ? "bg-[hsl(var(--ouro-primary))]" : "bg-[hsl(var(--ouro-muted-foreground)/0.5)]"
                  }`}
                  style={{ height: `${barHeight}px` }}
                />
              );
            })
          ) : (
            <div className="absolute inset-0 flex items-center px-1">
              <div className="h-1 flex-1 rounded bg-[hsl(var(--ouro-muted-foreground)/0.3)]">
                <div
                  className="h-full rounded bg-[hsl(var(--ouro-primary))] transition-all"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex-shrink-0 text-xs font-medium tabular-nums text-[hsl(var(--ouro-muted-foreground))]">
          {formatTime(currentTime)} / {formatTime(duration)}
        </div>
      </div>

      <audio
        ref={actualAudioRef as React.RefObject<HTMLAudioElement>}
        src={audioData}
        preload="auto"
        className="hidden"
      />
    </div>
  );
}
