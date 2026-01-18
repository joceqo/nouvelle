"use client";

import { useState, useCallback, useRef, useMemo } from "react";
import {
  useFloating,
  useClick,
  useDismiss,
  useInteractions,
  offset,
  flip,
  shift,
  FloatingPortal,
} from "@floating-ui/react";
import { FileIcon } from "@codesandbox/sandpack-react";
import clsx from "clsx";
import type { ProjectFiles } from "../types";
import { getLanguageFromExtension } from "../templates";

// Inline SVG icons
function ChevronRightIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
  );
}

function FolderOpenIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function MoreVerticalIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="1" />
      <circle cx="12" cy="5" r="1" />
      <circle cx="12" cy="19" r="1" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}

// Tree node type
interface TreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  children: TreeNode[];
}

// Build tree from flat file paths
function buildFileTree(files: ProjectFiles): TreeNode[] {
  const root: TreeNode[] = [];

  const sortedPaths = Object.keys(files).sort((a, b) => {
    // Folders first, then alphabetically
    const aDepth = a.split("/").length;
    const bDepth = b.split("/").length;
    const aDir = a.includes("/") ? a.split("/")[0] : "";
    const bDir = b.includes("/") ? b.split("/")[0] : "";

    if (aDir && !bDir) return -1;
    if (!aDir && bDir) return 1;
    return a.localeCompare(b);
  });

  for (const filePath of sortedPaths) {
    const parts = filePath.split("/");
    let currentLevel = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;

      const isFile = i === parts.length - 1;
      const currentPath = parts.slice(0, i + 1).join("/");

      let existing = currentLevel.find((n) => n.name === part);

      if (!existing) {
        const newNode: TreeNode = {
          name: part,
          path: currentPath,
          isFolder: !isFile,
          children: [],
        };
        currentLevel.push(newNode);
        existing = newNode;
      }

      if (!isFile) {
        currentLevel = existing.children;
      }
    }
  }

  // Sort each level: folders first, then files, alphabetically
  const sortLevel = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.isFolder && !b.isFolder) return -1;
      if (!a.isFolder && b.isFolder) return 1;
      return a.name.localeCompare(b.name);
    });
    for (const node of nodes) {
      if (node.children.length > 0) {
        sortLevel(node.children);
      }
    }
  };

  sortLevel(root);
  return root;
}

interface FileMenuProps {
  fileName: string;
  onRename: () => void;
  onDelete: () => void;
  canDelete: boolean;
}

function FileMenu({ fileName, onRename, onDelete, canDelete }: FileMenuProps) {
  const [isOpen, setIsOpen] = useState(false);

  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: setIsOpen,
    middleware: [offset(4), flip(), shift()],
    placement: "bottom-end",
  });

  const click = useClick(context);
  const dismiss = useDismiss(context);

  const { getReferenceProps, getFloatingProps } = useInteractions([
    click,
    dismiss,
  ]);

  const referenceProps = getReferenceProps();

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        className={clsx(
          "p-0.5 rounded flex items-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors",
          isOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        )}
        title="File options"
        data-open={isOpen}
        {...referenceProps}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          if (typeof referenceProps.onClick === 'function') {
            referenceProps.onClick(e as unknown as React.MouseEvent<Element, MouseEvent>);
          }
        }}
      >
        <MoreVerticalIcon />
      </button>

      {isOpen && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            className="bg-background border border-border rounded shadow-lg min-w-[120px] p-1 z-[9999]"
            {...getFloatingProps()}
          >
            <button
              type="button"
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-xs text-foreground hover:bg-accent transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onRename();
              }}
            >
              <PencilIcon />
              <span>Rename</span>
            </button>
            {canDelete && (
              <button
                type="button"
                className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-xs text-destructive hover:bg-destructive/10 transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  onDelete();
                }}
              >
                <TrashIcon />
                <span>Delete</span>
              </button>
            )}
          </div>
        </FloatingPortal>
      )}
    </>
  );
}

interface TreeItemProps {
  node: TreeNode;
  depth: number;
  activeFile: string;
  openTabs: string[];
  expandedFolders: Set<string>;
  renamingFile: string | null;
  renameValue: string;
  renameInputRef: React.RefObject<HTMLInputElement | null>;
  canDelete: boolean;
  editable: boolean;
  onFileClick: (path: string) => void;
  onFileDoubleClick: (path: string) => void;
  onToggleFolder: (path: string) => void;
  onStartRename: (path: string) => void;
  onRenameChange: (value: string) => void;
  onRenameSubmit: () => void;
  onRenameKeyDown: (e: React.KeyboardEvent) => void;
  onDeleteFile: (path: string) => void;
}

function TreeItem({
  node,
  depth,
  activeFile,
  openTabs,
  expandedFolders,
  renamingFile,
  renameValue,
  renameInputRef,
  canDelete,
  editable,
  onFileClick,
  onFileDoubleClick,
  onToggleFolder,
  onStartRename,
  onRenameChange,
  onRenameSubmit,
  onRenameKeyDown,
  onDeleteFile,
}: TreeItemProps) {
  const isExpanded = expandedFolders.has(node.path);
  const isActive = node.path === activeFile;
  const isOpen = openTabs.includes(node.path);
  const isRenaming = renamingFile === node.path;

  if (node.isFolder) {
    return (
      <div>
        <div
          className="flex items-center px-2 py-1 rounded cursor-pointer text-muted-foreground text-xs hover:bg-accent transition-colors"
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          onClick={() => onToggleFolder(node.path)}
          onKeyDown={(e) => e.key === "Enter" && onToggleFolder(node.path)}
          role="button"
          tabIndex={0}
        >
          <span className="shrink-0 flex items-center mr-1 text-muted-foreground/60">
            {isExpanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
          </span>
          <span className="shrink-0 flex items-center mr-1 opacity-80">
            {isExpanded ? <FolderOpenIcon /> : <FolderIcon />}
          </span>
          <span className="truncate">{node.name}</span>
        </div>
        {isExpanded && (
          <div>
            {node.children.map((child) => (
              <TreeItem
                key={child.path}
                node={child}
                depth={depth + 1}
                activeFile={activeFile}
                openTabs={openTabs}
                expandedFolders={expandedFolders}
                renamingFile={renamingFile}
                renameValue={renameValue}
                renameInputRef={renameInputRef}
                canDelete={canDelete}
                editable={editable}
                onFileClick={onFileClick}
                onFileDoubleClick={onFileDoubleClick}
                onToggleFolder={onToggleFolder}
                onStartRename={onStartRename}
                onRenameChange={onRenameChange}
                onRenameSubmit={onRenameSubmit}
                onRenameKeyDown={onRenameKeyDown}
                onDeleteFile={onDeleteFile}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={clsx(
        "group flex items-center justify-between px-2 py-1 rounded cursor-pointer text-xs transition-colors",
        isActive ? "bg-accent text-primary" : "text-muted-foreground hover:bg-accent"
      )}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
      onClick={() => !isRenaming && onFileClick(node.path)}
      onDoubleClick={() => !isRenaming && onFileDoubleClick(node.path)}
      onKeyDown={(e) => e.key === "Enter" && !isRenaming && onFileDoubleClick(node.path)}
      role="button"
      tabIndex={0}
    >
      <div className="flex items-center gap-1 flex-1 min-w-0">
        <span
          className={clsx("w-2 h-2 rounded-full shrink-0", isOpen ? "bg-success" : "bg-muted-foreground/50")}
        />
        <span className="shrink-0 flex items-center opacity-70">
          <FileIcon />
        </span>
        {isRenaming ? (
          <input
            ref={renameInputRef}
            type="text"
            value={renameValue}
            onChange={(e) => onRenameChange(e.target.value)}
            onKeyDown={onRenameKeyDown}
            onBlur={onRenameSubmit}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 px-1 py-0 text-xs bg-background border border-border text-foreground rounded focus:outline-none focus:border-primary"
          />
        ) : (
          <span className="truncate">{node.name}</span>
        )}
      </div>

      {editable && !isRenaming && (
        <FileMenu
          fileName={node.path}
          onRename={() => onStartRename(node.path)}
          onDelete={() => onDeleteFile(node.path)}
          canDelete={canDelete}
        />
      )}
    </div>
  );
}

interface FileExplorerProps {
  files: ProjectFiles;
  activeFile: string;
  openTabs: string[];
  onFileClick: (fileName: string) => void;
  onFileDoubleClick: (fileName: string) => void;
  onAddFile: (fileName: string, content: string, language: string) => void;
  onRenameFile: (oldName: string, newName: string) => void;
  onDeleteFile: (fileName: string) => void;
  editable?: boolean;
}

export function FileExplorer({
  files,
  activeFile,
  openTabs,
  onFileClick,
  onFileDoubleClick,
  onAddFile,
  onRenameFile,
  onDeleteFile,
  editable = true,
}: FileExplorerProps) {
  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [renamingFile, setRenamingFile] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);

  // Track expanded folders - default expand folders that contain active file
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => {
    const expanded = new Set<string>();
    // Expand all parent folders of all files initially
    for (const filePath of Object.keys(files)) {
      const parts = filePath.split("/");
      for (let i = 1; i < parts.length; i++) {
        expanded.add(parts.slice(0, i).join("/"));
      }
    }
    return expanded;
  });

  const fileTree = useMemo(() => buildFileTree(files), [files]);

  const handleToggleFolder = useCallback((folderPath: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  }, []);

  const handleAddFile = useCallback(() => {
    if (!newFileName.trim()) return;

    const extension = newFileName.split(".").pop() || "";
    const language = getLanguageFromExtension(extension);

    onAddFile(newFileName, "", language);
    setNewFileName("");
    setShowNewFileInput(false);
  }, [newFileName, onAddFile]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        handleAddFile();
      } else if (e.key === "Escape") {
        setShowNewFileInput(false);
        setNewFileName("");
      }
    },
    [handleAddFile]
  );

  const handleStartRename = useCallback((filePath: string) => {
    // Get just the filename from the path
    const fileName = filePath.split("/").pop() || filePath;
    setRenamingFile(filePath);
    setRenameValue(fileName);
    setTimeout(() => renameInputRef.current?.focus(), 0);
  }, []);

  const handleRenameSubmit = useCallback(() => {
    if (!renamingFile || !renameValue.trim()) {
      setRenamingFile(null);
      return;
    }

    // Build new path with same directory
    const parts = renamingFile.split("/");
    const newPath = parts.length > 1
      ? [...parts.slice(0, -1), renameValue].join("/")
      : renameValue;

    if (newPath !== renamingFile) {
      onRenameFile(renamingFile, newPath);
    }
    setRenamingFile(null);
  }, [renamingFile, renameValue, onRenameFile]);

  const handleRenameKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        handleRenameSubmit();
      } else if (e.key === "Escape") {
        setRenamingFile(null);
      }
    },
    [handleRenameSubmit]
  );

  const canDelete = Object.keys(files).length > 1;

  return (
    <div className="w-48 shrink-0 overflow-y-auto bg-muted border-r border-border">
      {/* Header */}
      <div className="p-2 border-b border-border">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">Files</span>
          {editable && (
            <button
              type="button"
              onClick={() => setShowNewFileInput(true)}
              className="text-xs text-primary hover:underline bg-transparent border-none cursor-pointer"
            >
              + New
            </button>
          )}
        </div>

        {/* New file input */}
        {showNewFileInput && (
          <div className="mt-2">
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="path/filename.js"
              autoFocus
              className="w-full px-2 py-1 rounded text-xs bg-background border border-border text-foreground focus:outline-none focus:border-primary"
            />
          </div>
        )}
      </div>

      {/* File tree */}
      <div className="p-1">
        {fileTree.map((node) => (
          <TreeItem
            key={node.path}
            node={node}
            depth={0}
            activeFile={activeFile}
            openTabs={openTabs}
            expandedFolders={expandedFolders}
            renamingFile={renamingFile}
            renameValue={renameValue}
            renameInputRef={renameInputRef}
            canDelete={canDelete}
            editable={editable}
            onFileClick={onFileClick}
            onFileDoubleClick={onFileDoubleClick}
            onToggleFolder={handleToggleFolder}
            onStartRename={handleStartRename}
            onRenameChange={setRenameValue}
            onRenameSubmit={handleRenameSubmit}
            onRenameKeyDown={handleRenameKeyDown}
            onDeleteFile={onDeleteFile}
          />
        ))}
      </div>
    </div>
  );
}
