"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import type { ProjectFiles, ExecutionState } from "../types";

// WebContainer types (from @webcontainer/api)
interface FileSystemTree {
  [key: string]: { file: { contents: string } } | { directory: FileSystemTree };
}

interface WebContainerProcess {
  output: ReadableStream<string>;
  exit: Promise<number>;
  kill: () => void;
}

interface WebContainerInstance {
  mount: (tree: FileSystemTree) => Promise<void>;
  spawn: (cmd: string, args: string[]) => Promise<WebContainerProcess>;
  on: (event: string, callback: (port: number, url: string) => void) => void;
  teardown: () => void;
  fs: {
    writeFile: (path: string, contents: string) => Promise<void>;
    mkdir: (path: string, options?: { recursive?: boolean }) => Promise<void>;
  };
}

// Singleton WebContainer instance (only one per page)
let webcontainerInstance: WebContainerInstance | null = null;
let bootPromise: Promise<WebContainerInstance> | null = null;
// Track if dependencies are installed (hash of package.json)
let installedDepsHash: string | null = null;

/**
 * Reset the WebContainer singleton (useful for error recovery)
 * Note: WebContainer can only be truly reset with a page reload
 * This function clears our references and attempts teardown
 */
export function resetWebContainer(): void {
  console.log("[WebContainer] Resetting...", {
    hasInstance: !!webcontainerInstance,
    hasBootPromise: !!bootPromise
  });

  if (webcontainerInstance) {
    try {
      console.log("[WebContainer] Calling teardown...");
      webcontainerInstance.teardown();
      console.log("[WebContainer] Teardown complete");
    } catch (err) {
      console.log("[WebContainer] Teardown error (expected):", err);
      // Ignore teardown errors - they're expected
    }
  }
  webcontainerInstance = null;
  bootPromise = null;
  installedDepsHash = null;
  console.log("[WebContainer] Reset complete - references cleared");
}

/**
 * Strip ANSI escape codes from terminal output
 */
function stripAnsi(str: string): string {
  // Remove ANSI escape sequences (colors, cursor movement, etc.)
  // eslint-disable-next-line no-control-regex
  return str.replace(/\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g, "")
    // Remove carriage returns and clean up
    .replace(/\r/g, "")
    // Remove standalone escape characters
    // eslint-disable-next-line no-control-regex
    .replace(/\x1B/g, "");
}

/**
 * Check if line is a spinner character for special handling
 */
function isSpinnerChar(str: string): boolean {
  return /^[|/\-\\⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]$/.test(str.trim());
}

/**
 * Clean and format npm/terminal output for display
 * Returns { text, isSpinner } to allow UI to handle spinners specially
 */
function formatLogLine(str: string): { text: string; isSpinner: boolean } | null {
  const cleaned = stripAnsi(str).trim();

  // Skip completely empty lines
  if (!cleaned) return null;

  // Skip npm timing/http verbose logs
  if (cleaned.startsWith("npm timing") || cleaned.startsWith("npm http")) return null;

  // Detect spinner characters
  if (isSpinnerChar(cleaned)) {
    return { text: cleaned, isSpinner: true };
  }

  return { text: cleaned, isSpinner: false };
}

/**
 * Simple hash function for change detection
 */
function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash.toString(36);
}

/**
 * Convert ProjectFiles to WebContainer FileSystemTree
 */
function filesToFileSystemTree(files: ProjectFiles): FileSystemTree {
  const tree: FileSystemTree = {};

  for (const [path, file] of Object.entries(files)) {
    const parts = path.split("/");
    let current: FileSystemTree = tree;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!part) continue;
      if (!current[part]) {
        current[part] = { directory: {} };
      }
      const node = current[part];
      if (node && "directory" in node) {
        current = node.directory;
      }
    }

    const fileName = parts[parts.length - 1];
    if (fileName) {
      current[fileName] = {
        file: { contents: file.content },
      };
    }
  }

  return tree;
}

/**
 * Generate Vite config for React if not present
 */
function getViteConfig(): string {
  return `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
  },
});
`;
}

/**
 * Ensure package.json has required deps
 */
function ensurePackageJson(files: ProjectFiles): string {
  const existing = files["package.json"];
  let pkg: Record<string, unknown> = {};

  if (existing) {
    try {
      pkg = JSON.parse(existing.content);
    } catch {
      // Invalid JSON, start fresh
    }
  }

  pkg.name = pkg.name || "preview-app";
  pkg.version = pkg.version || "1.0.0";
  pkg.type = "module";
  pkg.scripts = {
    ...(pkg.scripts as Record<string, string> || {}),
    dev: "vite",
  };
  pkg.dependencies = {
    ...(pkg.dependencies as Record<string, string> || {}),
    react: "^18.2.0",
    "react-dom": "^18.2.0",
  };
  pkg.devDependencies = {
    ...(pkg.devDependencies as Record<string, string> || {}),
    vite: "^5.0.0",
    "@vitejs/plugin-react": "^4.2.0",
  };

  return JSON.stringify(pkg, null, 2);
}

/**
 * Hook for WebContainer-based code execution
 */
export function useWebContainer() {
  const [state, setState] = useState<ExecutionState>({
    status: "idle",
    previewUrl: null,
    logs: [],
    error: null,
  });

  const processRef = useRef<WebContainerProcess | null>(null);

  const addLog = useCallback((log: string) => {
    // Format and filter the log line
    const formatted = formatLogLine(log);
    // Skip filtered lines
    if (!formatted) return;

    setState((prev) => {
      const logs = [...prev.logs];
      const lastIndex = logs.length - 1;
      const lastLog = logs[lastIndex];

      // For spinner characters, update the last line if it was also a spinner
      // This creates an animated effect instead of many lines
      if (formatted.isSpinner) {
        if (lastLog && /^[|/\-\\⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]$/.test(lastLog)) {
          logs[lastIndex] = formatted.text;
          return { ...prev, logs };
        }
        // First spinner - add it
        return { ...prev, logs: [...logs, formatted.text] };
      }

      // Avoid duplicate consecutive lines
      if (lastLog === formatted.text) return prev;

      // If last line was a spinner, replace it with real content
      if (lastLog && /^[|/\-\\⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]$/.test(lastLog)) {
        logs[lastIndex] = formatted.text;
        return { ...prev, logs };
      }

      return { ...prev, logs: [...logs, formatted.text] };
    });
  }, []);

  /**
   * Boot the WebContainer (singleton)
   */
  const boot = useCallback(async (retry = false): Promise<WebContainerInstance> => {
    console.log("[WebContainer] boot called", { retry, hasInstance: !!webcontainerInstance, hasPromise: !!bootPromise });

    if (webcontainerInstance) {
      console.log("[WebContainer] Returning existing instance");
      return webcontainerInstance;
    }

    if (bootPromise) {
      console.log("[WebContainer] Returning existing boot promise");
      return bootPromise;
    }

    setState((prev) => ({ ...prev, status: "booting", logs: [], error: null }));
    addLog("Booting WebContainer...");

    try {
      console.log("[WebContainer] Importing @webcontainer/api...");
      const { WebContainer } = await import("@webcontainer/api");
      console.log("[WebContainer] Calling WebContainer.boot()...");
      bootPromise = WebContainer.boot() as unknown as Promise<WebContainerInstance>;
      webcontainerInstance = await bootPromise;
      console.log("[WebContainer] Boot successful!");
      addLog("WebContainer ready!");
      return webcontainerInstance;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to boot WebContainer";
      console.log("[WebContainer] Boot error:", message, { retry });

      // Handle "only a single instance" error by resetting and retrying once
      if (message.includes("single") && message.includes("instance") && !retry) {
        addLog("Resetting WebContainer...");
        resetWebContainer();
        return boot(true);
      }

      // If we've already retried, suggest page reload
      const finalMessage = retry
        ? `${message}. Please reload the page to reset WebContainer.`
        : message;

      setState((prev) => ({ ...prev, status: "error", error: finalMessage }));
      bootPromise = null; // Reset promise so user can retry
      throw error;
    }
  }, [addLog]);

  /**
   * Run the preview with given files
   */
  const run = useCallback(
    async (files: ProjectFiles) => {
      try {
        // Kill any existing process
        processRef.current?.kill();
        processRef.current = null;

        setState({
          status: "booting",
          previewUrl: null,
          logs: [],
          error: null,
        });

        const container = await boot();

        // Prepare files with required configs
        const preparedFiles: ProjectFiles = { ...files };

        // Add vite.config.js if not present
        if (!preparedFiles["vite.config.js"]) {
          preparedFiles["vite.config.js"] = {
            content: getViteConfig(),
            language: "javascript",
          };
        }

        // Ensure package.json has required deps
        preparedFiles["package.json"] = {
          content: ensurePackageJson(preparedFiles),
          language: "json",
        };

        // Mount files
        addLog("Mounting files...");
        const fileTree = filesToFileSystemTree(preparedFiles);
        await container.mount(fileTree);

        // Check if we need to install dependencies (based on package.json hash)
        const packageJsonContent = preparedFiles["package.json"]?.content || "";
        const currentDepsHash = hashString(packageJsonContent);
        const needsInstall = installedDepsHash !== currentDepsHash;

        if (needsInstall) {
          // Install dependencies
          setState((prev) => ({ ...prev, status: "installing" }));
          addLog("Installing dependencies (npm install)...");

          const installProcess = await container.spawn("npm", ["install"]);

          installProcess.output.pipeTo(
            new WritableStream({
              write(chunk) {
                addLog(chunk);
              },
            })
          );

          const installExitCode = await installProcess.exit;
          if (installExitCode !== 0) {
            throw new Error(`npm install failed with exit code ${installExitCode}`);
          }

          // Cache the hash after successful install
          installedDepsHash = currentDepsHash;
          addLog("Dependencies installed!");
        } else {
          addLog("Dependencies cached, skipping install...");
        }

        // Start dev server
        setState((prev) => ({ ...prev, status: "starting" }));
        addLog("Starting dev server (npm run dev)...");

        const devProcess = await container.spawn("npm", ["run", "dev"]);
        processRef.current = devProcess;

        devProcess.output.pipeTo(
          new WritableStream({
            write(chunk) {
              addLog(chunk);
            },
          })
        );

        // Wait for server to be ready
        container.on("server-ready", (port, url) => {
          addLog(`Server ready on port ${port}!`);
          setState((prev) => ({
            ...prev,
            status: "ready",
            previewUrl: url,
          }));
        });

        // Handle process exit
        devProcess.exit.then((code) => {
          if (code !== 0) {
            addLog(`Dev server exited with code ${code}`);
          }
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        addLog(`Error: ${message}`);
        setState((prev) => ({
          ...prev,
          status: "error",
          error: message,
        }));
      }
    },
    [boot, addLog]
  );

  /**
   * Stop the preview
   */
  const stop = useCallback(() => {
    processRef.current?.kill();
    processRef.current = null;
    setState({
      status: "idle",
      previewUrl: null,
      logs: [],
      error: null,
    });
  }, []);

  /**
   * Update files without restarting (hot reload)
   */
  const updateFiles = useCallback(
    async (files: ProjectFiles) => {
      if (!webcontainerInstance || state.status !== "ready") {
        return;
      }

      for (const [path, file] of Object.entries(files)) {
        try {
          await webcontainerInstance.fs.writeFile(path, file.content);
        } catch {
          const dir = path.split("/").slice(0, -1).join("/");
          if (dir) {
            await webcontainerInstance.fs.mkdir(dir, { recursive: true });
          }
          await webcontainerInstance.fs.writeFile(path, file.content);
        }
      }
    },
    [state.status]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      processRef.current?.kill();
    };
  }, []);

  /**
   * Reset WebContainer instance (for error recovery)
   */
  const reset = useCallback(() => {
    processRef.current?.kill();
    processRef.current = null;
    resetWebContainer();
    setState({
      status: "idle",
      previewUrl: null,
      logs: [],
      error: null,
    });
  }, []);

  return {
    state,
    run,
    stop,
    reset,
    updateFiles,
    isRunning: state.status !== "idle" && state.status !== "error",
    isReady: state.status === "ready",
  };
}
