"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import type { MultiFileEditorOptions, TemplateType } from "./types";
import { EditorView } from "./components";
import { TEMPLATES } from "./templates";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    multiFileEditor: {
      /**
       * Insert a multi-file editor block
       */
      setMultiFileEditor: (attributes?: {
        template?: TemplateType;
      }) => ReturnType;
    };
  }
}

/**
 * MultiFileEditor extension for TipTap
 *
 * A Sandpack-like multi-file code editor with:
 * - File tree sidebar with tabs
 * - Template system (React, Vanilla JS, TypeScript)
 * - Run button with WebContainer execution
 * - CodeMirror 6 as default, Monaco as optional
 * - CSS variable-based theming
 *
 * @example
 * ```tsx
 * import { MultiFileEditor } from "novel";
 *
 * // Basic usage (CodeMirror + WebContainer)
 * const extensions = [
 *   MultiFileEditor.configure({
 *     defaultTemplate: "react",
 *   }),
 * ];
 *
 * // With Monaco editor
 * import MonacoEditor from "@monaco-editor/react";
 *
 * const MonacoWrapper = ({ value, language, onChange, editable, isDarkMode }) => (
 *   <MonacoEditor
 *     value={value}
 *     language={language}
 *     onChange={(v) => onChange(v || "")}
 *     options={{ readOnly: !editable }}
 *     theme={isDarkMode ? "vs-dark" : "vs-light"}
 *   />
 * );
 *
 * const extensions = [
 *   MultiFileEditor.configure({
 *     editorComponent: MonacoWrapper,
 *   }),
 * ];
 *
 * // With Tauri execution
 * const extensions = [
 *   MultiFileEditor.configure({
 *     onExecute: async (files) => {
 *       return await invoke("run_code", { files });
 *     },
 *     onStop: () => invoke("stop_execution"),
 *   }),
 * ];
 * ```
 */
export const MultiFileEditor = Node.create<MultiFileEditorOptions>({
  name: "multiFileEditor",

  addOptions() {
    return {
      HTMLAttributes: {},
      defaultTemplate: "react",
      editorComponent: undefined,
      onExecute: undefined,
      onStop: undefined,
      showFileExplorer: true,
      showTabs: true,
      showTemplateSelector: true,
      showRunButton: true,
      autoDetectLanguage: true,
    };
  },

  group: "block",

  content: "",

  marks: "",

  atom: true,

  draggable: true,

  addAttributes() {
    return {
      files: {
        default: JSON.stringify(TEMPLATES.react),
        parseHTML: (element) =>
          element.getAttribute("data-files") ||
          JSON.stringify(TEMPLATES[this.options.defaultTemplate]),
        renderHTML: (attributes) => ({
          "data-files": attributes.files,
        }),
      },
      activeFile: {
        default: "index.html",
        parseHTML: (element) =>
          element.getAttribute("data-active-file") || "index.html",
        renderHTML: (attributes) => ({
          "data-active-file": attributes.activeFile,
        }),
      },
      template: {
        default: "react",
        parseHTML: (element) =>
          (element.getAttribute("data-template") as TemplateType) || "react",
        renderHTML: (attributes) => ({
          "data-template": attributes.template,
        }),
      },
      openTabs: {
        default: JSON.stringify(["index.html"]),
        parseHTML: (element) =>
          element.getAttribute("data-open-tabs") ||
          JSON.stringify(["index.html"]),
        renderHTML: (attributes) => ({
          "data-open-tabs": attributes.openTabs,
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="multi-file-editor"]',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(
        { "data-type": "multi-file-editor" },
        this.options.HTMLAttributes,
        HTMLAttributes
      ),
    ];
  },

  addNodeView() {
    const options = this.options;
    return ReactNodeViewRenderer(
      (props) => <EditorView {...props} options={options} />,
      {
        attrs: this.options.HTMLAttributes,
      }
    );
  },

  addCommands() {
    return {
      setMultiFileEditor:
        (attributes) =>
        ({ commands }) => {
          const template = attributes?.template || this.options.defaultTemplate;
          const templateFiles = TEMPLATES[template];
          const fileKeys = Object.keys(templateFiles);

          return commands.insertContent([
            {
              type: this.name,
              attrs: {
                files: JSON.stringify(templateFiles),
                activeFile: fileKeys[0] || "index.html",
                template,
                openTabs: JSON.stringify(fileKeys.slice(0, 3)),
              },
            },
            {
              type: 'paragraph',
            },
          ]);
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Alt-m": () => this.editor.commands.setMultiFileEditor(),

      // Arrow Down: Exit to next node when node is selected (not editing inside)
      ArrowDown: ({ editor }) => {
        const { selection, doc } = editor.state;
        const { $from, $to } = selection;

        console.log('[MultiFileEditor] ArrowDown pressed', {
          from: $from.pos,
          to: $to.pos,
          parentNode: $from.parent.type.name,
          isNodeSelection: selection instanceof NodeSelection,
        });

        // Only handle if the entire node is selected (node selection)
        if (selection instanceof NodeSelection && selection.node.type.name === this.name) {
          console.log('[MultiFileEditor] Node is selected, exiting down');
          const pos = $to.pos + 1;
          const nodeAfter = doc.nodeAt(pos);

          if (!nodeAfter) {
            editor.commands.insertContentAt(pos, { type: 'paragraph' });
          }

          editor.commands.setTextSelection(pos);
          return true;
        }

        return false;
      },

      // Arrow Up: Exit to previous node when node is selected
      ArrowUp: ({ editor }) => {
        const { selection, doc } = editor.state;
        const { $from } = selection;

        console.log('[MultiFileEditor] ArrowUp pressed', {
          from: $from.pos,
          parentNode: $from.parent.type.name,
          isNodeSelection: selection instanceof NodeSelection,
        });

        // Only handle if the entire node is selected (node selection)
        if (selection instanceof NodeSelection && selection.node.type.name === this.name) {
          console.log('[MultiFileEditor] Node is selected, exiting up');
          const pos = $from.pos - 1;
          if (pos >= 0) {
            editor.commands.setTextSelection(pos);
            return true;
          }
        }

        return false;
      },
    };
  },
});

export default MultiFileEditor;
