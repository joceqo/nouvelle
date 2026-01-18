"use client";

import { useState } from "react";
import type { TemplateType } from "../types";

interface ToolbarProps {
  template: TemplateType;
  onTemplateChange: (template: TemplateType) => void;
  canRun: boolean;
  isRunning: boolean;
  onRun: () => void;
  onStop: () => void;
  showFileExplorer: boolean;
  onToggleFileExplorer: () => void;
  showTemplateSelector?: boolean;
  showRunButton?: boolean;
}

function CrossOriginDialog({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-[9999] bg-black/70"
      onClick={onClose}
    >
      <div
        className="bg-background border border-border rounded-lg p-6 max-w-[500px] w-[90%] text-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="m-0 mb-4 text-lg font-semibold">
          Cross-Origin Isolation Required
        </h3>
        <p className="m-0 mb-4 text-sm leading-relaxed text-muted-foreground">
          WebContainers require <strong className="text-foreground">Cross-Origin Isolation</strong> headers to run code in the browser.
          Your server needs to send these HTTP headers:
        </p>
        <pre className="m-0 mb-4 p-3 rounded text-xs overflow-auto bg-muted text-foreground font-mono">
{`Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Opener-Policy: same-origin`}
        </pre>
        <p className="m-0 mb-4 text-sm text-muted-foreground">
          <strong className="text-foreground">Next.js example</strong> (next.config.js):
        </p>
        <pre className="m-0 mb-4 p-3 rounded text-[0.7rem] overflow-auto bg-muted text-foreground font-mono">
{`async headers() {
  return [{
    source: "/:path*",
    headers: [
      { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ],
  }];
}`}
        </pre>
        <p className="m-0 mb-4 text-xs text-muted-foreground">
          Note: These headers may affect loading external resources. Use <code className="bg-muted px-1 rounded">credentialless</code> instead of <code className="bg-muted px-1 rounded">require-corp</code> if you have issues.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => window.open("https://webcontainers.io/guides/configuring-headers", "_blank")}
            className="px-4 py-2 rounded text-xs cursor-pointer bg-background border border-border text-foreground hover:bg-accent transition-colors"
          >
            Learn More
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded text-xs cursor-pointer bg-success hover:bg-success/90 text-white border-none transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

export function Toolbar({
  template,
  onTemplateChange,
  canRun,
  isRunning,
  onRun,
  onStop,
  showFileExplorer,
  onToggleFileExplorer,
  showTemplateSelector = true,
  showRunButton = true,
}: ToolbarProps) {
  const [showCOIDialog, setShowCOIDialog] = useState(false);

  const handleRun = () => {
    // Check for Cross-Origin Isolation
    if (typeof window !== "undefined" && !window.crossOriginIsolated) {
      setShowCOIDialog(true);
      return;
    }
    onRun();
  };

  return (
    <div className="flex items-center justify-between p-3 bg-muted border-b border-border">
      {/* Left side */}
      <div className="flex items-center gap-2">
        {showTemplateSelector && (
          <>
            <span className="text-sm font-medium text-muted-foreground">
              Template:
            </span>
            <select
              value={template}
              onChange={(e) => onTemplateChange(e.target.value as TemplateType)}
              className="text-xs rounded px-2 py-1 cursor-pointer bg-background border border-border text-foreground"
            >
              <option value="react">React</option>
              <option value="vanilla">Vanilla JS</option>
              <option value="typescript">TypeScript</option>
              <option value="empty">Empty</option>
            </select>
          </>
        )}
      </div>

      {/* Right side */}
      <div className="flex items-center gap-2">
        {/* Run/Stop Button */}
        {showRunButton && canRun && (
          isRunning ? (
            <button
              type="button"
              onClick={onStop}
              className="flex items-center gap-1 px-3 py-1 rounded text-xs font-medium cursor-pointer bg-destructive hover:bg-destructive/90 text-white border-none transition-colors"
              title="Stop execution"
            >
              <span>■</span> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRun}
              className="flex items-center gap-1 px-3 py-1 rounded text-xs font-medium cursor-pointer bg-success hover:bg-success/90 text-white border-none transition-colors"
              title="Run code"
            >
              <span>▶</span> Run
            </button>
          )
        )}

        {/* Toggle file explorer */}
        <button
          type="button"
          onClick={onToggleFileExplorer}
          className="px-2 py-1 rounded text-xs cursor-pointer bg-background border border-border text-foreground hover:bg-accent transition-colors"
        >
          {showFileExplorer ? "Hide Files" : "Show Files"}
        </button>

        {/* ESC hint */}
        <span className="text-xs text-muted-foreground">
          ESC to exit
        </span>
      </div>

      {showCOIDialog && <CrossOriginDialog onClose={() => setShowCOIDialog(false)} />}
    </div>
  );
}
