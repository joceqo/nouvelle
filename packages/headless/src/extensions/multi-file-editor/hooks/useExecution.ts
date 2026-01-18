"use client";

import { useState, useCallback } from "react";
import type { ProjectFiles, ExecutionState, ExecutionResult } from "../types";
import { useWebContainer } from "./useWebContainer";
import { isFrontendProject } from "../utils";

export interface UseExecutionOptions {
  /**
   * Custom execution handler (for Tauri/Electron)
   * If provided, this will be used instead of WebContainer
   */
  onExecute?: (files: ProjectFiles) => Promise<ExecutionResult>;
  /**
   * Custom stop handler
   */
  onStop?: () => void;
}

/**
 * Unified execution hook that supports both WebContainer and custom handlers
 */
export function useExecution(options: UseExecutionOptions = {}) {
  const { onExecute, onStop } = options;

  // WebContainer for browser execution
  const webContainer = useWebContainer();

  // Custom execution state (for Tauri/Electron)
  const [customState, setCustomState] = useState<ExecutionState>({
    status: "idle",
    previewUrl: null,
    logs: [],
    error: null,
  });

  const [isCustomRunning, setIsCustomRunning] = useState(false);

  /**
   * Run code with the appropriate handler
   */
  const run = useCallback(
    async (files: ProjectFiles) => {
      // Use custom handler if provided
      if (onExecute) {
        setIsCustomRunning(true);
        setCustomState({
          status: "starting",
          previewUrl: null,
          logs: ["Starting execution..."],
          error: null,
        });

        try {
          const result = await onExecute(files);

          if (result.success) {
            setCustomState({
              status: "ready",
              previewUrl: result.previewUrl || null,
              logs: result.logs || ["Execution complete"],
              error: null,
            });
          } else {
            setCustomState({
              status: "error",
              previewUrl: null,
              logs: result.logs || [],
              error: result.error || "Execution failed",
            });
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unknown error";
          setCustomState({
            status: "error",
            previewUrl: null,
            logs: [],
            error: message,
          });
        } finally {
          setIsCustomRunning(false);
        }
        return;
      }

      // Use WebContainer for frontend projects in browser
      if (isFrontendProject(files)) {
        webContainer.run(files);
      } else {
        // For non-frontend projects without custom handler,
        // show an error message
        setCustomState({
          status: "error",
          previewUrl: null,
          logs: [],
          error: "Backend execution requires a custom onExecute handler (Tauri/Electron)",
        });
      }
    },
    [onExecute, webContainer]
  );

  /**
   * Stop execution
   */
  const stop = useCallback(() => {
    if (onStop) {
      onStop();
    }
    webContainer.stop();
    setIsCustomRunning(false);
    setCustomState({
      status: "idle",
      previewUrl: null,
      logs: [],
      error: null,
    });
  }, [onStop, webContainer]);

  /**
   * Clear output
   */
  const clear = useCallback(() => {
    setCustomState({
      status: "idle",
      previewUrl: null,
      logs: [],
      error: null,
    });
  }, []);

  // Determine which state to use
  const state = onExecute ? customState : webContainer.state;
  const isRunning = onExecute ? isCustomRunning : webContainer.isRunning;
  const isReady = onExecute
    ? customState.status === "ready"
    : webContainer.isReady;

  return {
    state,
    run,
    stop,
    reset: webContainer.reset,
    clear,
    isRunning,
    isReady,
    updateFiles: webContainer.updateFiles,
  };
}
