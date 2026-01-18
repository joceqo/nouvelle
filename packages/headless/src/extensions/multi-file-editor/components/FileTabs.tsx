"use client";

import { useRef, useCallback } from "react";
import { FileIcon, CloseIcon } from "@codesandbox/sandpack-react";
import clsx from "clsx";

interface FileTabsProps {
  openTabs: string[];
  activeFile: string;
  lockedTabs: Set<string>;
  onTabClick: (fileName: string) => void;
  onTabDoubleClick: (fileName: string) => void;
  onTabClose: (fileName: string) => void;
}

export function FileTabs({
  openTabs,
  activeFile,
  lockedTabs,
  onTabClick,
  onTabDoubleClick,
  onTabClose,
}: FileTabsProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Handle horizontal scroll with mouse wheel
  const handleWheel = useCallback((e: React.WheelEvent) => {
    if (containerRef.current) {
      e.preventDefault();
      containerRef.current.scrollLeft += e.deltaY;
    }
  }, []);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent, currentIndex: number) => {
      const currentTab = openTabs[currentIndex];
      if (!currentTab) return;

      if (e.key === "Enter") {
        onTabClick(currentTab);
      } else if (e.key === "ArrowLeft" && currentIndex > 0) {
        const prevTab = openTabs[currentIndex - 1];
        if (prevTab) {
          e.preventDefault();
          onTabClick(prevTab);
        }
      } else if (e.key === "ArrowRight" && currentIndex < openTabs.length - 1) {
        const nextTab = openTabs[currentIndex + 1];
        if (nextTab) {
          e.preventDefault();
          onTabClick(nextTab);
        }
      } else if (e.key === "Home" && openTabs.length > 0) {
        const firstTab = openTabs[0];
        if (firstTab) {
          e.preventDefault();
          onTabClick(firstTab);
        }
      } else if (e.key === "End" && openTabs.length > 0) {
        const lastTab = openTabs[openTabs.length - 1];
        if (lastTab) {
          e.preventDefault();
          onTabClick(lastTab);
        }
      }
    },
    [openTabs, onTabClick]
  );

  return (
    <div
      ref={containerRef}
      className="flex items-center overflow-x-auto shrink-0 h-9 bg-muted border-b border-border scrollbar-thin scrollbar-thumb-muted-foreground/30"
      onWheel={handleWheel}
      role="tablist"
    >
      {openTabs.map((fileName, index) => {
        const isActive = fileName === activeFile;
        const isLocked = lockedTabs.has(fileName);

        return (
          <div
            key={fileName}
            className={clsx(
              "group flex items-center gap-1.5 px-3 py-2 cursor-pointer shrink-0 border-r border-border transition-colors",
              isActive
                ? "bg-background text-foreground border-b-2 border-b-primary"
                : "text-muted-foreground hover:bg-accent"
            )}
            onClick={() => onTabClick(fileName)}
            onDoubleClick={() => onTabDoubleClick(fileName)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            role="tab"
            tabIndex={isActive ? 0 : -1}
            aria-selected={isActive}
          >
            <span className="flex items-center opacity-70">
              <FileIcon />
            </span>
            <span
              className={clsx("truncate max-w-[120px] text-xs", !isLocked && "italic opacity-80")}
              title={isLocked ? fileName : `${fileName} (preview - double-click to keep open)`}
            >
              {fileName}
            </span>

            {/* Close button - visible on hover or when active */}
            {openTabs.length > 1 && (
              <button
                type="button"
                className={clsx(
                  "p-0.5 rounded flex items-center text-muted-foreground hover:bg-accent transition-colors",
                  isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  onTabClose(fileName);
                }}
                title="Close tab"
              >
                <CloseIcon />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
