// Components
export {
  EditorRoot,
  EditorContent,
  type EditorContentProps,
  EditorBubble,
  EditorBubbleItem,
  EditorCommand,
  EditorCommandList,
  EditorCommandItem,
  EditorCommandEmpty,
  useEditor,
  type EditorInstance,
  type JSONContent,
  NodeHandle,
  useNodeHandle,
  DEFAULT_NODE_CONFIG,
  createNodeConfig,
  type NodeHandleProps,
  type NodeHandleContextValue,
  type NodeConfig,
  type NodeTagName,
  type NodeOffsetConfig,
  AddButton,
  DragButton,
  type MenuItem,
  type DragButtonProps,
  type AddButtonProps,
  handleBlockDrop,
} from "./components";

// Extensions
export {
  AIHighlight,
  removeAIHighlight,
  addAIHighlight,
  CodeBlockLowlight,
  HorizontalRule,
  ImageResizer,
  InputRule,
  Placeholder,
  StarterKit,
  TaskItem,
  TaskList,
  TiptapImage,
  TiptapUnderline,
  MarkdownExtension,
  TextStyle,
  Color,
  HighlightExtension,
  CustomKeymap,
  TiptapLink,
  UpdatedImage,
  Youtube,
  Twitter,
  Mathematics,
  CharacterCount,
  Command,
  renderItems,
  createSuggestionItems,
  handleCommandNavigation,
  type SuggestionItem,
  // Multi-file editor
  MultiFileEditor,
  type ProjectFile,
  type ProjectFiles,
  type TemplateType,
  type ExecutionStatus,
  type ExecutionState,
  type ExecutionResult,
  type EditorComponentProps,
  type MultiFileEditorOptions,
  type MultiFileEditorAttrs,
  // Transcription capture
  TranscriptionCapture,
  voiceMemoSlashCommand,
  type TranscriptionCaptureOptions,
  type TranscriptionCaptureAttributes,
} from "./extensions";

// Plugins
export {
  UploadImagesPlugin,
  type UploadFn,
  type ImageUploadOptions,
  createImageUpload,
  handleImageDrop,
  handleImagePaste,
} from "./plugins";

// Utils
export {
  isValidUrl,
  getUrlFromString,
  getPrevText,
  getAllContent,
  // Whisper transcription
  preloadWhisperModel,
  transcribeWithWorker,
  preloadWhisperOnIdle,
  isWhisperPreloaded,
  subscribeToPreloadState,
  getPreloadState,
  terminateWhisperWorker,
  type WhisperModel,
  type PreloadState,
  type TranscribeOptions,
  type TranscribeSegment,
  // Whisper React hook
  useWhisperTranscription,
  type TranscriptSegment,
  type TranscriptionResult,
  type UseWhisperTranscriptionOptions,
  type UseWhisperTranscriptionReturn,
  // Media capture
  isMediaCaptureSupported,
  captureScreen,
  captureWebcam,
  captureBeReal,
  captureFromStream,
  canvasToDataUrl,
  dataUrlToBlob,
  blobToDataUrl,
  type CaptureOptions,
  type CaptureResult,
} from "./utils";

// Store and Atoms
export { queryAtom, rangeAtom } from "./utils/atoms";

// Re-export lowlight for code block configuration
export { createLowlight, common, all } from "lowlight";
