"use client";

import { useEffect, useRef, useState } from "react";
import type { EditorComponentProps } from "../types";

/**
 * CodeMirror 6 editor component
 * Dynamically loads CodeMirror to avoid SSR issues
 */
export function CodeMirrorEditor({
  value,
  language,
  onChange,
  editable,
  isDarkMode = false,
  onExitUp,
  onExitDown,
  onEscape,
  focusPosition,
}: EditorComponentProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<unknown>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const onChangeRef = useRef(onChange);
  const onExitUpRef = useRef(onExitUp);
  const onExitDownRef = useRef(onExitDown);
  const onEscapeRef = useRef(onEscape);
  // Generation counter to track valid initialization (handles StrictMode)
  const initVersionRef = useRef(0);
  // Unique instance ID for debugging
  const instanceIdRef = useRef(Math.random().toString(36).substring(7));

  // Keep callback refs updated
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onExitUpRef.current = onExitUp;
    onExitDownRef.current = onExitDown;
    onEscapeRef.current = onEscape;
  }, [onExitUp, onExitDown, onEscape]);

  // Initialize CodeMirror
  useEffect(() => {
    const id = instanceIdRef.current;
    // Increment version - any previous async operations will see stale version
    const currentVersion = ++initVersionRef.current;
    console.log(`[CM ${id}] useEffect START - version: ${currentVersion}`);
    
    if (!containerRef.current) {
      console.log(`[CM ${id}] No container, returning`);
      return;
    }

    // Destroy existing editor if any (for re-initialization)
    if (viewRef.current) {
      console.log(`[CM ${id}] Destroying existing editor`);
      (viewRef.current as { destroy: () => void }).destroy();
      viewRef.current = null;
    }

    const loadCodeMirror = async () => {
      console.log(`[CM ${id}] loadCodeMirror START - version: ${currentVersion}`);
      const { EditorView, basicSetup } = await import("codemirror");
      const { EditorState } = await import("@codemirror/state");
      const { oneDark } = await import("@codemirror/theme-one-dark");

      // Check if this initialization is still valid (not superseded by newer one)
      if (initVersionRef.current !== currentVersion) {
        console.log(`[CM ${id}] Version mismatch after import (${currentVersion} vs ${initVersionRef.current}), aborting`);
        return;
      }
      
      if (!containerRef.current) {
        console.log(`[CM ${id}] No container after import, aborting`);
        return;
      }

      // Clear existing editor content
      containerRef.current.innerHTML = "";

      // Get language support
      const languageSupport = await getLanguageSupport(language);
      
      // Check version again after language loading
      if (initVersionRef.current !== currentVersion || !containerRef.current) {
        console.log(`[CM ${id}] Version mismatch after language load, aborting`);
        return;
      }

      // Import keymap for keyboard handling
      const { keymap } = await import("@codemirror/view");
      const { Prec } = await import("@codemirror/state");

      // Check version after keymap import
      if (initVersionRef.current !== currentVersion || !containerRef.current) {
        console.log(`[CM ${id}] Version mismatch after keymap import, aborting`);
        return;
      }

      // Create high-priority keymap for navigation (must run before basicSetup's keymaps)
      const navigationKeymap = Prec.highest(keymap.of([
        {
          key: "Escape",
          run: () => {
            console.log(`[CM ${id}] Escape pressed, calling onEscape`);
            if (onEscapeRef.current) {
              onEscapeRef.current();
              return true;
            }
            return false;
          },
        },
        {
          key: "ArrowUp",
          run: (view) => {
            const { state } = view;
            const { from } = state.selection.main;
            const line = state.doc.lineAt(from);
            const isFirstLine = line.number === 1;
            console.log(`[CM ${id}] ArrowUp pressed - line: ${line.number}/${state.doc.lines}, isFirstLine: ${isFirstLine}`);
            // If cursor is on the first line, exit upward
            if (isFirstLine) {
              console.log(`[CM ${id}] Exiting upward, calling onExitUp`);
              onExitUpRef.current?.();
              return true;
            }
            return false; // Let CodeMirror handle normal navigation
          },
        },
        {
          key: "ArrowDown",
          run: (view) => {
            const { state } = view;
            const { from } = state.selection.main;
            const line = state.doc.lineAt(from);
            const isLastLine = line.number === state.doc.lines;
            console.log(`[CM ${id}] ArrowDown pressed - line: ${line.number}/${state.doc.lines}, isLastLine: ${isLastLine}`);
            // If cursor is on the last line, exit downward
            if (isLastLine) {
              console.log(`[CM ${id}] Exiting downward, calling onExitDown`);
              onExitDownRef.current?.();
              return true;
            }
            return false; // Let CodeMirror handle normal navigation
          },
        },
      ]));

      const extensions = [
        navigationKeymap, // Must be first for highest priority
        basicSetup,
        EditorView.lineWrapping,
        EditorState.readOnly.of(!editable),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        // CSS variable theming
        EditorView.theme({
          "&": {
            backgroundColor: "var(--novel-mfe-bg-primary, var(--background, #1e1e1e))",
            color: "var(--novel-mfe-text-primary, var(--foreground, #d4d4d4))",
            fontSize: "13px",
            height: "100%",
          },
          "&.cm-editor": {
            height: "100%",
          },
          ".cm-scroller": {
            fontFamily: "var(--novel-mfe-font-mono, ui-monospace, monospace)",
            overflow: "auto",
            height: "100%",
          },
          ".cm-content": {
            caretColor: "var(--novel-mfe-text-accent, var(--primary, #fff))",
            padding: "0.75rem 0",
          },
          ".cm-gutters": {
            backgroundColor: "var(--novel-mfe-bg-primary, var(--background, #1e1e1e))",
            color: "var(--novel-mfe-text-muted, var(--muted-foreground, #858585))",
            border: "none",
            borderRight: "1px solid var(--novel-mfe-border-default, var(--border, #333))",
          },
          ".cm-activeLineGutter": {
            backgroundColor: "var(--novel-mfe-bg-accent, var(--accent, #2a2a2a))",
          },
          ".cm-activeLine": {
            backgroundColor: "var(--novel-mfe-bg-accent, var(--accent, #2a2a2a))",
          },
          ".cm-selectionBackground": {
            backgroundColor: "var(--novel-mfe-selection, var(--accent, #264f78)) !important",
          },
          "&.cm-focused .cm-selectionBackground": {
            backgroundColor: "var(--novel-mfe-selection, var(--accent, #264f78)) !important",
          },
          ".cm-cursor": {
            borderLeftColor: "var(--novel-mfe-text-accent, var(--primary, #fff))",
          },
        }),
      ];

      // Add dark theme if enabled
      if (isDarkMode) {
        extensions.push(oneDark);
      }

      if (languageSupport) {
        extensions.push(languageSupport);
      }

      const state = EditorState.create({
        doc: value,
        extensions,
      });

      // Final version check before creating editor
      if (initVersionRef.current !== currentVersion || !containerRef.current) {
        console.log(`[CM ${id}] Version mismatch before create, aborting`);
        return;
      }

      console.log(`[CM ${id}] Creating EditorView, version: ${currentVersion}, value length: ${value.length}`);
      const view = new EditorView({
        state,
        parent: containerRef.current,
      });

      viewRef.current = view;
      setIsLoaded(true);
      console.log(`[CM ${id}] Editor created successfully`);
    };

    loadCodeMirror();

    // Cleanup function for StrictMode and unmount
    return () => {
      console.log(`[CM ${id}] CLEANUP - version was: ${currentVersion}, current: ${initVersionRef.current}`);
      if (viewRef.current) {
        (viewRef.current as { destroy: () => void }).destroy();
        viewRef.current = null;
      }
    };
  }, [language, editable, isDarkMode]);

  // Update content when value changes externally
  useEffect(() => {
    if (!viewRef.current || !isLoaded) return;

    const view = viewRef.current as {
      state: { doc: { toString: () => string; length: number } };
      dispatch: (tr: { changes: { from: number; to: number; insert: string } }) => void;
    };
    const currentValue = view.state.doc.toString();
    if (currentValue !== value) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
      });
    }
  }, [value, isLoaded]);

  // Handle focus position (when entering from above/below)
  useEffect(() => {
    const id = instanceIdRef.current;
    console.log(`[CM ${id}] Focus position effect - focusPosition: ${focusPosition}, isLoaded: ${isLoaded}, hasView: ${!!viewRef.current}`);
    
    if (!viewRef.current || !isLoaded || !focusPosition) {
      console.log(`[CM ${id}] Focus position effect - skipping (viewRef: ${!!viewRef.current}, isLoaded: ${isLoaded}, focusPosition: ${focusPosition})`);
      return;
    }

    const view = viewRef.current as {
      state: { doc: { line: (n: number) => { from: number; to: number }; lines: number } };
      dispatch: (spec: unknown) => void;
      focus: () => void;
    };

    console.log(`[CM ${id}] Applying focus position: ${focusPosition}, total lines: ${view.state.doc.lines}`);

    if (focusPosition === 'end') {
      // Move cursor to the end of the last line
      const lastLine = view.state.doc.line(view.state.doc.lines);
      console.log(`[CM ${id}] Moving to last line, pos: ${lastLine.to}`);
      view.dispatch({
        selection: { anchor: lastLine.to },
        scrollIntoView: true,
      });
      console.log(`[CM ${id}] Focused on last line: ${view.state.doc.lines}`);
    } else if (focusPosition === 'start') {
      // Move cursor to the start of the first line
      const firstLine = view.state.doc.line(1);
      console.log(`[CM ${id}] Moving to first line, pos: ${firstLine.from}`);
      view.dispatch({
        selection: { anchor: firstLine.from },
        scrollIntoView: true,
      });
      console.log(`[CM ${id}] Focused on first line`);
    }
    
    view.focus();
    console.log(`[CM ${id}] Called view.focus()`);
  }, [focusPosition, isLoaded]);

  return (
    <div
      ref={containerRef}
      className="h-full overflow-hidden bg-background"
    />
  );
}

/**
 * Dynamically load language support for CodeMirror
 */
async function getLanguageSupport(language: string) {
  try {
    switch (language.toLowerCase()) {
      case "javascript":
      case "js": {
        const { javascript } = await import("@codemirror/lang-javascript");
        return javascript();
      }
      case "typescript":
      case "ts": {
        const { javascript } = await import("@codemirror/lang-javascript");
        return javascript({ typescript: true });
      }
      case "jsx": {
        const { javascript } = await import("@codemirror/lang-javascript");
        return javascript({ jsx: true });
      }
      case "tsx": {
        const { javascript } = await import("@codemirror/lang-javascript");
        return javascript({ jsx: true, typescript: true });
      }
      case "python":
      case "py": {
        const { python } = await import("@codemirror/lang-python");
        return python();
      }
      case "html": {
        const { html } = await import("@codemirror/lang-html");
        return html();
      }
      case "css": {
        const { css } = await import("@codemirror/lang-css");
        return css();
      }
      case "json": {
        const { json } = await import("@codemirror/lang-json");
        return json();
      }
      case "markdown":
      case "md": {
        const { markdown } = await import("@codemirror/lang-markdown");
        return markdown();
      }
      case "sql": {
        const { sql } = await import("@codemirror/lang-sql");
        return sql();
      }
      case "rust":
      case "rs": {
        const { rust } = await import("@codemirror/lang-rust");
        return rust();
      }
      case "cpp":
      case "c++":
      case "c": {
        const { cpp } = await import("@codemirror/lang-cpp");
        return cpp();
      }
      case "java": {
        const { java } = await import("@codemirror/lang-java");
        return java();
      }
      case "php": {
        const { php } = await import("@codemirror/lang-php");
        return php();
      }
      case "go":
      case "golang": {
        const { go } = await import("@codemirror/lang-go");
        return go();
      }
      case "xml": {
        const { xml } = await import("@codemirror/lang-xml");
        return xml();
      }
      case "yaml":
      case "yml": {
        const { yaml } = await import("@codemirror/lang-yaml");
        return yaml();
      }
      case "scss":
      case "sass": {
        const { sass } = await import("@codemirror/lang-sass");
        return sass();
      }
      case "less": {
        const { less } = await import("@codemirror/lang-less");
        return less();
      }
      case "vue": {
        const { vue } = await import("@codemirror/lang-vue");
        return vue();
      }
      default:
        return null;
    }
  } catch (error) {
    console.warn(`Failed to load language support for "${language}":`, error);
    return null;
  }
}
