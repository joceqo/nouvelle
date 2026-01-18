import {
  useFloating,
  offset,
  flip,
  shift,
  autoUpdate,
  FloatingPortal,
  useHover,
  useInteractions,
  useDismiss,
} from "@floating-ui/react";
import clsx from "clsx";
import {
  GripVertical,
  Plus,
  Trash2,
  Copy,
  Clipboard,
  RemoveFormatting,
} from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { useNodeHandle, type NodeHandleContextValue } from "./node-handle";

export interface MenuItem {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  shortcut?: string;
  onClick: () => void;
  variant?: "default" | "destructive";
}

export interface DragButtonProps {
  className?: string;
  menuClassName?: string;
  menuItems?: MenuItem[];
  additionalItems?: MenuItem[];
  children?: ReactNode;
}

export interface AddButtonProps {
  className?: string;
  tooltipClassName?: string;
  children?: ReactNode;
}

// Safely get node handle context with fallback
function useSafeNodeHandle(): NodeHandleContextValue | null {
  try {
    return useNodeHandle();
  } catch {
    return null;
  }
}

export function AddButton({ className, tooltipClassName, children }: AddButtonProps) {
  const context = useSafeNodeHandle();
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);

  const { refs, floatingStyles, context: floatingContext } = useFloating({
    open: isTooltipOpen,
    onOpenChange: setIsTooltipOpen,
    placement: "top",
    middleware: [offset(6), flip(), shift()],
  });

  const hover = useHover(floatingContext, { delay: { open: 500, close: 0 } });
  const { getReferenceProps, getFloatingProps } = useInteractions([hover]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!context?.editor || context.nodePos === null) return;

      const { editor, nodePos } = context;
      const nodeSize = editor.state.doc.nodeAt(nodePos)?.nodeSize ?? 1;

      // Option/Alt+click inserts above, regular click inserts below
      const insertPos = e.altKey ? nodePos : nodePos + nodeSize;

      editor
        .chain()
        .focus()
        .insertContentAt(insertPos, { type: "paragraph" })
        .setTextSelection(insertPos + 1)
        .run();

      // Trigger slash command menu
      editor.commands.insertContent("/");
    },
    [context]
  );

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        onClick={handleClick}
        onMouseDown={(e) => e.preventDefault()}
        className={className ?? "flex items-center justify-center w-6 h-6 rounded border-none bg-transparent cursor-pointer"}
        aria-label="Add block"
        {...getReferenceProps()}
      >
        {children ?? <Plus className="h-4 w-4" />}
      </button>

      {isTooltipOpen && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            className={tooltipClassName ?? "px-2 py-1 rounded text-xs whitespace-nowrap bg-foreground text-background"}
            {...getFloatingProps()}
          >
            Click to add below • Option+click for above
          </div>
        </FloatingPortal>
      )}
    </>
  );
}

AddButton.displayName = "AddButton";

export function DragButton({
  className,
  menuClassName,
  menuItems,
  additionalItems,
  children,
}: DragButtonProps) {
  const context = useSafeNodeHandle();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const { refs, floatingStyles, context: floatingContext } = useFloating({
    open: isMenuOpen,
    onOpenChange: setIsMenuOpen,
    placement: "bottom-start",
    middleware: [offset(4), flip(), shift()],
    whileElementsMounted: autoUpdate,
  });

  const dismiss = useDismiss(floatingContext);
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  const closeMenu = useCallback(() => {
    setIsMenuOpen(false);
    context?.setLocked(false);
  }, [context]);

  const openMenu = useCallback(() => {
    setIsMenuOpen(true);
    context?.setLocked(true);
  }, [context]);

  const defaultMenuItems: MenuItem[] = [
    {
      icon: Trash2,
      label: "Delete",
      onClick: () => {
        if (!context?.editor || context.nodePos === null) return;
        const { editor, nodePos } = context;
        const nodeSize = editor.state.doc.nodeAt(nodePos)?.nodeSize ?? 1;
        editor.chain().focus().deleteRange({ from: nodePos, to: nodePos + nodeSize }).run();
        closeMenu();
      },
      variant: "destructive",
    },
    {
      icon: Copy,
      label: "Duplicate",
      shortcut: "⌘D",
      onClick: () => {
        if (!context?.editor || context.nodePos === null || !context.node) return;
        const { editor, nodePos, node } = context;
        const endPos = nodePos + node.nodeSize;
        editor
          .chain()
          .focus()
          .insertContentAt(endPos, node.toJSON())
          .run();
        closeMenu();
      },
    },
    {
      icon: Clipboard,
      label: "Copy",
      shortcut: "⌘C",
      onClick: () => {
        if (!context?.editor || context.nodePos === null || !context.node) return;
        const { editor, nodePos, node } = context;
        const nodeSize = node.nodeSize;
        // Select the node and copy
        editor
          .chain()
          .focus()
          .setTextSelection({ from: nodePos, to: nodePos + nodeSize })
          .run();
        document.execCommand("copy");
        closeMenu();
      },
    },
    {
      icon: RemoveFormatting,
      label: "Clear formatting",
      onClick: () => {
        if (!context?.editor || context.nodePos === null || !context.node) return;
        const { editor, nodePos, node } = context;
        // Select content INSIDE the node
        const from = nodePos + 1;
        const to = nodePos + node.nodeSize - 1;

        editor
          .chain()
          .focus()
          .setTextSelection({ from, to })
          .clearNodes()      // Convert block nodes (heading, quote, etc.) to paragraph FIRST
          .unsetAllMarks()   // Then remove inline marks (bold, italic, etc.)
          .run();
        closeMenu();
      },
    },
  ];

  // Combine default items with additional items, or use custom menuItems
  const items = menuItems ?? [...defaultMenuItems, ...(additionalItems ?? [])];

  const handleClick = useCallback((e: React.MouseEvent) => {
    console.log("[DragButton] handleClick called", {
      isMenuOpen,
      nodeType: context?.node?.type?.name,
      nodePos: context?.nodePos,
    });
    e.stopPropagation(); // Prevent click from bubbling
    if (isMenuOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  }, [isMenuOpen, closeMenu, openMenu, context]);

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      console.log("[DragButton] handleDragStart called", {
        hasEditor: !!context?.editor,
        nodePos: context?.nodePos,
        hasNode: !!context?.node,
        nodeType: context?.node?.type?.name,
      });

      if (!context?.editor || context.nodePos === null || !context.node) {
        console.log("[DragButton] Early return - missing context");
        e.preventDefault();
        return;
      }

      const { editor, nodePos, node } = context;

      console.log("[DragButton] Starting drag for node:", node.type.name, "at pos:", nodePos);

      // Set the node as the drag data
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", node.textContent);
      e.dataTransfer.setData(
        "application/prosemirror-node",
        JSON.stringify({ pos: nodePos, node: node.toJSON() })
      );

      // Select the node for visual feedback
      editor.chain().focus().setNodeSelection(nodePos).run();
      console.log("[DragButton] Node selection set, drag data:", {
        effectAllowed: e.dataTransfer.effectAllowed,
        types: e.dataTransfer.types,
      });
    },
    [context]
  );

  const handleDragEnd = useCallback(
    (e: React.DragEvent) => {
      console.log("[DragButton] handleDragEnd called", {
        dropEffect: e.dataTransfer.dropEffect,
      });
    },
    []
  );

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        onClick={handleClick}
        onMouseDown={(e) => {
          console.log("[DragButton] mouseDown - NOT preventing default (to allow drag)");
          e.stopPropagation(); // Prevent selection changes, but allow drag
        }}
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        className={className ?? "flex items-center justify-center w-6 h-6 rounded border-none bg-transparent cursor-grab"}
        aria-label="Drag handle"
        aria-expanded={isMenuOpen}
        aria-haspopup="menu"
        {...getReferenceProps()}
      >
        {children ?? <GripVertical className="h-4 w-4" />}
      </button>

      {isMenuOpen && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            className={menuClassName ?? "flex flex-col min-w-40 p-1 rounded-lg border border-border bg-background text-foreground shadow-md"}
            role="menu"
            {...getFloatingProps()}
          >
            {items.map((item, index) => (
              <button
                key={`${item.label}-${index}`}
                type="button"
                role="menuitem"
                onClick={item.onClick}
                data-variant={item.variant}
                className={clsx(
                  "flex items-center gap-2 p-2 rounded border-none bg-transparent cursor-pointer text-sm w-full text-left hover:bg-accent",
                  item.variant === "destructive" && "text-destructive"
                )}
              >
                <item.icon className="h-4 w-4" />
                <span className="flex-1">{item.label}</span>
                {item.shortcut && (
                  <span className="text-muted-foreground text-xs">{item.shortcut}</span>
                )}
              </button>
            ))}
          </div>
        </FloatingPortal>
      )}
    </>
  );
}

DragButton.displayName = "DragButton";
