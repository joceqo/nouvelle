"use client";

import { useState, useEffect, useRef } from "react";
import type { ExecutionState } from "../types";

function UrlPopover({ url }: { url: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const textarea = document.createElement("textarea");
      textarea.value = url;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleMouseEnter = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => setIsOpen(false), 200);
  };

  return (
    <div className="relative" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      <span className="text-xs text-muted-foreground truncate max-w-[200px] cursor-help inline-block">
        {url}
      </span>
      {isOpen && (
        <div className="absolute top-full left-0 mt-1 z-50 p-2 rounded-md border border-border bg-popover text-popover-foreground shadow-md min-w-[300px] max-w-[500px]">
          <div className="text-xs font-mono break-all mb-2">{url}</div>
          <div className="flex items-center gap-2 mb-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-2 py-1 rounded text-xs cursor-pointer bg-muted border border-border text-foreground hover:bg-accent transition-colors shrink-0"
            >
              {copied ? "Copied!" : "Copy URL"}
            </button>
          </div>
          <div className="text-xs text-muted-foreground border-t border-border pt-2">
            <strong className="text-foreground">Note:</strong> This URL is session-bound and only works in the embedded iframe. Opening in a new tab won't work — WebContainer instances are tied to this page's context for security.
          </div>
        </div>
      )}
    </div>
  );
}

interface PreviewProps {
  state: ExecutionState;
  onStop: () => void;
  onReset?: () => void;
  onCollapse: () => void;
  isCollapsed: boolean;
}

export function Preview({
  state,
  onStop,
  onReset,
  onCollapse,
  isCollapsed,
}: PreviewProps) {
  const [iframeErrors, setIframeErrors] = useState<string[]>([]);

  // Listen for error messages from iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "runtime-error" && event.data?.error) {
        setIframeErrors((prev) => [...prev, event.data.error]);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // Clear errors when status changes
  useEffect(() => {
    if (state.status === "booting" || state.status === "installing") {
      setIframeErrors([]);
    }
  }, [state.status]);

  const getStatusText = () => {
    switch (state.status) {
      case "booting":
        return "Booting...";
      case "installing":
        return "Installing dependencies...";
      case "starting":
        return "Starting server...";
      case "ready":
        return "Ready";
      case "error":
        return "Error";
      default:
        return "";
    }
  };

  const getStatusClass = () => {
    switch (state.status) {
      case "ready":
        return "text-success";
      case "error":
        return "text-destructive";
      default:
        return "text-muted-foreground";
    }
  };

  if (isCollapsed) {
    return (
      <div className="flex items-center justify-between px-3 py-2 bg-muted border-t border-border">
        <span className={`text-xs ${getStatusClass()}`}>
          {getStatusText()}
        </span>
        <button
          type="button"
          onClick={onCollapse}
          className="text-xs cursor-pointer bg-transparent border-none text-muted-foreground hover:text-foreground"
        >
          ▲ Expand
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[300px] bg-muted">
      {/* Header */}
      <div className="flex items-center justify-between px-3 shrink-0 h-9 bg-muted border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Preview
          </span>
          <span className={`text-xs ${getStatusClass()}`}>
            {getStatusText()}
          </span>
          {state.previewUrl && (
            <UrlPopover url={state.previewUrl} />
          )}
        </div>
        <div className="flex items-center gap-2">
          {state.status !== "idle" && (
            <button
              type="button"
              onClick={onStop}
              className="px-2 py-0.5 rounded text-xs cursor-pointer bg-background border border-border text-destructive hover:bg-accent transition-colors"
            >
              Stop
            </button>
          )}
          <button
            type="button"
            onClick={onCollapse}
            className="text-xs cursor-pointer bg-transparent border-none text-muted-foreground hover:text-foreground"
          >
            ▼
          </button>
        </div>
      </div>

      {/* Runtime errors */}
      {iframeErrors.length > 0 && (
        <div className="px-3 py-2 overflow-y-auto max-h-24 bg-destructive/10 border-b border-destructive/30">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-destructive">
              Runtime Errors ({iframeErrors.length})
            </span>
            <button
              type="button"
              onClick={() => setIframeErrors([])}
              className="text-xs cursor-pointer bg-transparent border-none text-destructive hover:underline"
            >
              Clear
            </button>
          </div>
          {iframeErrors.map((error, index) => (
            <div
              key={`${error}-${index}`}
              className="text-xs font-mono py-1 text-destructive"
            >
              {error}
            </div>
          ))}
        </div>
      )}

      {/* Content */}
      {state.previewUrl ? (
        <iframe
          src={state.previewUrl}
          title="Preview"
          className="flex-1 w-full border-none bg-white"
        />
      ) : (
        <div className="flex-1 p-3 overflow-y-auto bg-background text-muted-foreground font-mono text-xs">
          {state.error ? (
            <div className="flex flex-col gap-2">
              <div className="text-destructive">{state.error}</div>
              <div className="flex gap-2">
                {onReset && (
                  <button
                    type="button"
                    onClick={onReset}
                    className="px-2 py-1 rounded text-xs cursor-pointer bg-muted border border-border text-foreground hover:bg-accent transition-colors"
                  >
                    Reset WebContainer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-2 py-1 rounded text-xs cursor-pointer bg-muted border border-border text-foreground hover:bg-accent transition-colors"
                >
                  Reload Page
                </button>
              </div>
            </div>
          ) : (
            state.logs.map((log, index) => (
              <div key={`${log.slice(0, 20)}-${index}`}>{log}</div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
