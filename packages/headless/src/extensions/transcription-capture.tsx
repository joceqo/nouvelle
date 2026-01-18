import { Node, mergeAttributes, type Editor, type Range } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { TranscriptionCaptureComponent } from "./transcription-capture-component";
import type { TranscriptSegment, WhisperModel } from "../utils/use-whisper-transcription";
import type { SuggestionItem } from "./slash-command";

export interface TranscriptionCaptureAttributes {
  /** JSON stringified transcript segments */
  transcript: string;
  /** Audio blob URL or base64 */
  audioData: string | null;
  /** Screen capture base64 data URL */
  screenCapture: string | null;
  /** Webcam capture base64 data URL */
  webcamCapture: string | null;
  /** Recording state: idle | recording | processing | complete */
  recordingState: "idle" | "recording" | "processing" | "complete";
  /** Timestamp when captures were taken */
  capturedAt: number | null;
}

export interface TranscriptionCaptureOptions {
  HTMLAttributes: Record<string, unknown>;
  /** Whisper model to use (default: "small") */
  whisperModel?: WhisperModel;
  /**
   * Custom transcription function - bypasses built-in browser Whisper.
   * Use this for desktop apps with local Whisper binary or external APIs.
   * Receives the audio blob and optional language code (e.g., "french", "english").
   */
  transcribe?: (audioBlob: Blob, language?: string) => Promise<TranscriptSegment[]>;
  /** JPEG quality for captures (0-1) */
  captureQuality?: number;
  /** Max width for captured images */
  captureMaxWidth?: number;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    transcriptionCapture: {
      /** Insert a transcription capture block */
      setTranscriptionCapture: () => ReturnType;
    };
  }
}

/**
 * TranscriptionCapture Extension
 *
 * A TipTap node that combines:
 * - Browser-based speech-to-text using Whisper WASM
 * - BeReal-style dual capture (screen + webcam)
 * - Audio playback with transcript
 */
export const TranscriptionCapture = Node.create<TranscriptionCaptureOptions>({
  name: "transcriptionCapture",
  group: "block",
  draggable: true,
  atom: true,

  addOptions() {
    return {
      HTMLAttributes: {},
      whisperModel: "small" as WhisperModel,
      transcribe: undefined,
      captureQuality: 0.8,
      captureMaxWidth: 1920,
    };
  },

  addAttributes() {
    return {
      transcript: {
        default: "[]",
        parseHTML: (element) => element.getAttribute("data-transcript") || "[]",
        renderHTML: (attributes) => ({
          "data-transcript": attributes.transcript,
        }),
      },
      audioData: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-audio"),
        renderHTML: (attributes) => ({
          "data-audio": attributes.audioData,
        }),
      },
      screenCapture: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-screen"),
        renderHTML: (attributes) => ({
          "data-screen": attributes.screenCapture,
        }),
      },
      webcamCapture: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-webcam"),
        renderHTML: (attributes) => ({
          "data-webcam": attributes.webcamCapture,
        }),
      },
      recordingState: {
        default: "idle",
        parseHTML: (element) =>
          (element.getAttribute("data-state") as TranscriptionCaptureAttributes["recordingState"]) ||
          "idle",
        renderHTML: (attributes) => ({
          "data-state": attributes.recordingState,
        }),
      },
      capturedAt: {
        default: null,
        parseHTML: (element) => {
          const val = element.getAttribute("data-captured-at");
          return val ? Number.parseInt(val, 10) : null;
        },
        renderHTML: (attributes) => ({
          "data-captured-at": attributes.capturedAt?.toString() ?? null,
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="transcription-capture"]',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-type": "transcription-capture",
      }),
    ];
  },

  addCommands() {
    return {
      setTranscriptionCapture:
        () =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: {},
          });
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(TranscriptionCaptureComponent, {
      attrs: {
        ...this.options.HTMLAttributes,
        "data-whisper-model": this.options.whisperModel ?? "small",
        "data-capture-quality": String(this.options.captureQuality ?? 0.8),
        "data-capture-max-width": String(this.options.captureMaxWidth ?? 1920),
      },
    });
  },
});

/**
 * Microphone icon for slash command
 */
function MicrophoneIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="22" />
    </svg>
  );
}

/**
 * Default slash command item for Voice Memo / Transcription Capture
 *
 * Usage:
 * ```tsx
 * import { createSuggestionItems, voiceMemoSlashCommand } from "novel";
 *
 * const items = createSuggestionItems([
 *   // ... other items
 *   voiceMemoSlashCommand,
 * ]);
 * ```
 */
export const voiceMemoSlashCommand: SuggestionItem = {
  title: "Voice Memo",
  description: "Record audio with transcription",
  icon: <MicrophoneIcon />,
  searchTerms: ["voice", "audio", "record", "transcription", "whisper", "speech", "memo", "dictate"],
  command: ({ editor, range }: { editor: Editor; range: Range }) => {
    editor
      .chain()
      .focus()
      .deleteRange(range)
      .setTranscriptionCapture()
      .run();
  },
};
