import type { ComponentType } from "react";

/**
 * A single file in the project
 */
export interface ProjectFile {
  content: string;
  language: string;
}

/**
 * Collection of project files
 * Key is the file path (e.g., "src/App.jsx", "index.html")
 */
export type ProjectFiles = Record<string, ProjectFile>;

/**
 * Template types available
 */
export type TemplateType = "react" | "vanilla" | "typescript" | "empty";

/**
 * Execution status states
 */
export type ExecutionStatus =
  | "idle"
  | "booting"
  | "installing"
  | "starting"
  | "ready"
  | "error";

/**
 * Execution state for the preview
 */
export interface ExecutionState {
  status: ExecutionStatus;
  previewUrl: string | null;
  logs: string[];
  error: string | null;
}

/**
 * Result from custom execution handler
 */
export interface ExecutionResult {
  success: boolean;
  previewUrl?: string;
  error?: string;
  logs?: string[];
}

/**
 * Props for custom editor components (CodeMirror or Monaco)
 */
export interface EditorComponentProps {
  /** Current file content */
  value: string;
  /** Programming language for syntax highlighting */
  language: string;
  /** Callback when content changes */
  onChange: (value: string) => void;
  /** Whether the editor is editable */
  editable: boolean;
  /** CSS class name for styling */
  className?: string;
  /** Whether dark mode is enabled */
  isDarkMode?: boolean;
  /** Callback when user tries to exit upward (Arrow Up on first line) */
  onExitUp?: () => void;
  /** Callback when user tries to exit downward (Arrow Down on last line) */
  onExitDown?: () => void;
  /** Callback when user presses Escape to exit the editor */
  onEscape?: () => void;
  /** Where to place cursor when focusing: 'start' (first line) or 'end' (last line) */
  focusPosition?: 'start' | 'end';
}

/**
 * Options for the MultiFileEditor extension
 */
export interface MultiFileEditorOptions {
  /**
   * HTML attributes to add to the wrapper element
   */
  // biome-ignore lint/suspicious/noExplicitAny: TipTap pattern
  HTMLAttributes: Record<string, any>;

  /**
   * Default template to use for new editors
   * @default "react"
   */
  defaultTemplate: TemplateType;

  /**
   * Custom editor component (default: CodeMirror)
   * Can be used to swap in Monaco editor
   */
  editorComponent?: ComponentType<EditorComponentProps>;

  /**
   * Custom execution handler (for Tauri/Electron apps)
   * If not provided, uses WebContainer in browser
   */
  onExecute?: (files: ProjectFiles) => Promise<ExecutionResult>;

  /**
   * Custom stop handler
   */
  onStop?: () => void;

  /**
   * Whether to show the file explorer sidebar
   * @default true
   */
  showFileExplorer: boolean;

  /**
   * Whether to show the file tabs
   * @default true
   */
  showTabs: boolean;

  /**
   * Whether to show the template selector
   * @default true
   */
  showTemplateSelector: boolean;

  /**
   * Whether to show the run button
   * @default true
   */
  showRunButton: boolean;

  /**
   * Whether to auto-detect language from code content
   * @default true
   */
  autoDetectLanguage: boolean;
}

/**
 * Node attributes stored in TipTap document
 */
export interface MultiFileEditorAttrs {
  /** JSON stringified ProjectFiles */
  files: string;
  /** Currently active file path */
  activeFile: string;
  /** Currently selected template */
  template: TemplateType;
  /** JSON stringified array of open tab paths */
  openTabs: string;
}
