// Main extension
export { MultiFileEditor, default } from "./multi-file-editor";

// Types
export type {
  ProjectFile,
  ProjectFiles,
  TemplateType,
  ExecutionStatus,
  ExecutionState,
  ExecutionResult,
  EditorComponentProps,
  MultiFileEditorOptions,
  MultiFileEditorAttrs,
} from "./types";

// Components (for custom implementations)
export {
  Toolbar,
  FileExplorer,
  FileTabs,
  Preview,
  CodeMirrorEditor,
  EditorView,
} from "./components";

// Hooks (for custom implementations)
export { useDarkMode, useWebContainer, useExecution } from "./hooks";

// Templates
export { TEMPLATES, getLanguageFromExtension, getDefaultContent } from "./templates";

// Utils
export {
  detectLanguage,
  detectLanguageSync,
  isFrontendProject,
  isExecutableFile,
  findEntryPoint,
  getFileIcon,
  getLanguageDisplayName,
  sortFiles,
} from "./utils";
