import { useCurrentEditor } from "@tiptap/react";
import {
  useFloating,
  offset,
  flip,
  shift,
  autoUpdate,
  FloatingPortal,
} from "@floating-ui/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";

// Per-node tag name types for offset configuration
export type NodeTagName =
  | "ALL"
  | "LI"
  | "LI_MARKER"
  | "LI_CHECKBOX"
  | "P"
  | "PRE"
  | "BLOCKQUOTE"
  | "H1"
  | "H2"
  | "H3"
  | "H4"
  | "H5"
  | "H6";

export interface NodeOffsetConfig {
  offsetX?: number;
  offsetY?: number;
}

export type NodeConfig = Partial<Record<NodeTagName, NodeOffsetConfig>>;

// Multipliers for deriving specific node offsets from ALL
const NODE_OFFSET_MULTIPLIERS: Partial<Record<NodeTagName, { x: number; y: number }>> = {
  LI_MARKER: { x: 2, y: 0.5 },    // List markers need more horizontal offset
  LI_CHECKBOX: { x: 0, y: 1 },    // Checkboxes need no extra horizontal offset
};

/**
 * Create a full NodeConfig from a partial config.
 * If only ALL is provided, other values are derived using multipliers.
 * Specific overrides take precedence.
 */
export function createNodeConfig(config: NodeConfig): NodeConfig {
  const all = config.ALL ?? { offsetX: 8, offsetY: 4 };
  const baseX = all.offsetX ?? 8;
  const baseY = all.offsetY ?? 4;

  const derived: NodeConfig = { ALL: all };

  // Apply multipliers to derive specific node configs
  for (const [key, mult] of Object.entries(NODE_OFFSET_MULTIPLIERS)) {
    const nodeKey = key as NodeTagName;
    // Only derive if not explicitly provided
    if (!config[nodeKey]) {
      derived[nodeKey] = {
        offsetX: baseX * mult.x,
        offsetY: baseY * mult.y,
      };
    }
  }

  // Merge with explicit overrides
  return { ...derived, ...config };
}

// Default config: derived from ALL with specific overrides
export const DEFAULT_NODE_CONFIG: NodeConfig = createNodeConfig({
  ALL: { offsetX: 8, offsetY: 4 },
});

export interface NodeHandleProps {
  children: ReactNode;
  className?: string;
  offsetX?: number;
  offsetY?: number;
  nodeConfig?: NodeConfig;
}

export interface NodeHandleContextValue {
  editor: Editor | null;
  nodeElement: Element | null;
  nodePos: number | null;
  node: Node | null;
  setLocked: (locked: boolean) => void;
  isLocked: boolean;
  hide: () => void;
}

const NodeHandleContext = createContext<NodeHandleContextValue | null>(null);

export function useNodeHandle(): NodeHandleContextValue {
  const context = useContext(NodeHandleContext);
  if (!context) {
    throw new Error("useNodeHandle must be used within a NodeHandle component");
  }
  return context;
}

// Get the tag name type for offset configuration
function getNodeTagName(element: Element): NodeTagName | null {
  const tagName = element.tagName.toUpperCase();

  // Check for list items with special handling
  if (tagName === "LI") {
    // Check if it's a task list item
    const checkbox = element.querySelector('input[type="checkbox"]');
    if (checkbox) return "LI_CHECKBOX";

    // Check if it has a marker
    const marker = element.querySelector(".list-marker, li::marker");
    if (marker) return "LI_MARKER";

    return "LI_MARKER"; // Default for list items
  }

  // Standard block elements
  const validTags: NodeTagName[] = [
    "P",
    "PRE",
    "BLOCKQUOTE",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
  ];
  if (validTags.includes(tagName as NodeTagName)) {
    return tagName as NodeTagName;
  }

  return null;
}

// Check if a point is within an element's bounding rect (with optional padding)
function isPointInElement(x: number, y: number, element: Element, padding = 0): boolean {
  const rect = element.getBoundingClientRect();
  return (
    x >= rect.left - padding &&
    x <= rect.right + padding &&
    y >= rect.top - padding &&
    y <= rect.bottom + padding
  );
}

// Find a block node at the given coordinates
function getNodeAtCoords(x: number, y: number, editorElement: Element, debug = false): Element | null {
  const selectors = [
    "li",
    "p",
    "pre",
    "blockquote",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    ".node-imageBlock",
    "[data-type]",
    "[data-node-view-wrapper]",
    ".react-renderer",
  ].join(", ");

  const elements = document.elementsFromPoint(x, y);

  if (debug) {
    console.log("[NodeHandle] ===== getNodeAtCoords debug =====");
    console.log("[NodeHandle] Coords:", x, y);
    console.log("[NodeHandle] Editor element:", editorElement.tagName, editorElement.className);
    console.log("[NodeHandle] Selectors:", selectors);
    console.log("[NodeHandle] elementsFromPoint count:", elements.length);
    elements.forEach((e, i) => {
      const matchesSelector = e.matches(selectors);
      const inEditor = e.closest(".ProseMirror") === editorElement;
      console.log(`[NodeHandle] [${i}] ${e.tagName}.${e.className} | matches: ${matchesSelector} | inEditor: ${inEditor}`);
    });
  }

  // Find the topmost element that is a direct child of the editor (top-level block)
  // This ensures we select the block the cursor is actually over, not a parent wrapper
  for (const e of elements) {
    // Skip if not within the editor
    if (e.closest(".ProseMirror") !== editorElement) {
      if (debug) console.log("[NodeHandle] Skipping (not in editor):", e.tagName);
      continue;
    }

    // Check for react-renderer (custom nodes) - but verify mouse is within its bounds
    const reactRenderer = e.closest(".react-renderer");
    if (reactRenderer && reactRenderer.closest(".ProseMirror") === editorElement) {
      // Only return if the mouse is actually within this node's visual bounds
      // This prevents large nodes from "capturing" detection for areas they don't visually occupy
      if (isPointInElement(x, y, reactRenderer)) {
        const wrapper = reactRenderer.querySelector("[data-node-view-wrapper]");
        if (debug) console.log("[NodeHandle] Found react-renderer:", reactRenderer.className);
        return wrapper || reactRenderer;
      } else if (debug) {
        console.log("[NodeHandle] react-renderer found but point not in bounds");
      }
    }

    // Check for NodeViewWrapper directly
    if (e.hasAttribute("data-node-view-wrapper")) {
      const parent = e.closest(".react-renderer") || e;
      if (isPointInElement(x, y, parent)) {
        if (debug) console.log("[NodeHandle] Found NodeViewWrapper:", e.className);
        return e;
      } else if (debug) {
        console.log("[NodeHandle] NodeViewWrapper found but point not in bounds");
      }
    }
  }

  if (debug) {
    console.log("[NodeHandle] No react-renderer/NodeViewWrapper found, checking standard blocks...");
  }

  // Then standard block nodes - use selector matching + editor scope check
  // Removed the strict parent check (elem.parentElement === editorElement) because
  // block elements in ProseMirror are NOT direct children of the editor element
  const element = elements.find(
    (elem) => {
      const matchesSelector = elem.matches(selectors);
      const inEditor = elem.closest(".ProseMirror") === editorElement;
      if (debug) {
        console.log(`[NodeHandle] Checking: ${elem.tagName} | matches: ${matchesSelector} | inEditor: ${inEditor}`);
      }
      return matchesSelector && inEditor;
    }
  );

  if (debug) {
    console.log("[NodeHandle] Standard element result:", element?.tagName, element?.className);
  }

  // If inside list item, return the li
  if (element) {
    const listItem = element.closest("li");
    if (listItem && listItem.closest(".ProseMirror") === editorElement) {
      if (debug) console.log("[NodeHandle] Returning list item");
      return listItem;
    }
  }

  if (debug && element) {
    console.log("[NodeHandle] Returning element:", element.tagName);
  }

  return element || null;
}

export function NodeHandle({
  children,
  className,
  offsetX = 8,
  offsetY = 4,
  nodeConfig,
}: NodeHandleProps) {
  const { editor } = useCurrentEditor();
  const [visible, setVisible] = useState(false);
  const [nodeElement, setNodeElement] = useState<Element | null>(null);
  const [nodePos, setNodePos] = useState<number | null>(null);
  const [node, setNode] = useState<Node | null>(null);

  // Use refs to avoid stale closure issues
  const isLockedRef = useRef(false);
  const isHoveringRef = useRef(false);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Calculate current offset based on node element
  // Priority: specific node config > ALL config > component props
  const currentOffset = useMemo(() => {
    const allConfig = nodeConfig?.ALL;
    const defaultX = allConfig?.offsetX ?? offsetX;
    const defaultY = allConfig?.offsetY ?? offsetY;

    if (!nodeElement) return { x: defaultX, y: defaultY };

    const tagName = getNodeTagName(nodeElement);
    if (tagName && nodeConfig?.[tagName]) {
      const config = nodeConfig[tagName];
      return {
        x: config?.offsetX ?? defaultX,
        y: config?.offsetY ?? defaultY,
      };
    }
    return { x: defaultX, y: defaultY };
  }, [nodeElement, nodeConfig, offsetX, offsetY]);

  const { refs, floatingStyles } = useFloating({
    placement: "left-start",
    middleware: [
      offset({ mainAxis: -currentOffset.x, crossAxis: currentOffset.y }),
      flip(),
      shift(),
    ],
    whileElementsMounted: autoUpdate,
  });

  const cancelHide = useCallback(() => {
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    if (isLockedRef.current || isHoveringRef.current) return;

    hideTimeoutRef.current = setTimeout(() => {
      if (!isLockedRef.current && !isHoveringRef.current) {
        setVisible(false);
        setNodeElement(null);
        setNodePos(null);
        setNode(null);
      }
    }, 150);
  }, []);

  const setLocked = useCallback(
    (locked: boolean) => {
      isLockedRef.current = locked;
      if (locked) {
        cancelHide();
      }
    },
    [cancelHide]
  );

  // Get ProseMirror node position from DOM element
  const getNodePosFromElement = useCallback(
    (element: Element, debug = false): { pos: number; node: Node } | null => {
      if (!editor?.view) {
        if (debug) console.log("[NodeHandle] getNodePosFromElement: no editor view");
        return null;
      }

      const view = editor.view;

      try {
        // For React NodeViews, we need to use the .react-renderer parent
        // which is the actual ProseMirror node view container
        let targetElement = element;
        if (element.hasAttribute("data-node-view-wrapper")) {
          const reactRenderer = element.closest(".react-renderer");
          if (reactRenderer) {
            targetElement = reactRenderer;
            if (debug) console.log("[NodeHandle] Using react-renderer parent for pos");
          }
        }

        const pos = view.posAtDOM(targetElement, 0);
        if (debug) console.log("[NodeHandle] posAtDOM result:", pos, "for", targetElement.tagName, targetElement.className);
        if (pos === undefined || pos === null) return null;

        const $pos = view.state.doc.resolve(pos);

        // For atom nodes (like multiFileEditor), posAtDOM returns the position
        // at the node itself, so $pos.node() might return the parent
        // We need to check if we're at an atom node boundary
        const nodeAfter = $pos.nodeAfter;
        if (nodeAfter) {
          if (debug) console.log("[NodeHandle] Found nodeAfter:", nodeAfter.type.name, "at pos:", $pos.pos);
          // We're at the position just before a node
          return { pos: $pos.pos, node: nodeAfter };
        }

        // Fallback to the original behavior
        const resolvedNode = $pos.node();
        if (resolvedNode) {
          if (debug) console.log("[NodeHandle] Fallback resolvedNode:", resolvedNode.type.name, "at pos:", $pos.before($pos.depth));
          return { pos: $pos.before($pos.depth), node: resolvedNode };
        }
      } catch (err) {
        if (debug) console.log("[NodeHandle] getNodePosFromElement error:", err);
        // Position resolution can fail for certain elements
        return null;
      }

      return null;
    },
    [editor]
  );

  // Document-level mouse tracking with editor bounds check
  useEffect(() => {
    if (!editor?.view) return;

    const editorElement = editor.view.dom;
    // Debug mode - set to true to enable logging (throttled)
    const DEBUG = true;
    let lastDebugTime = 0;
    const DEBUG_THROTTLE = 100; // Log every 100ms max for debugging

    const handleMouseMove = (e: MouseEvent) => {
      if (isLockedRef.current) return;

      const editorRect = editorElement.getBoundingClientRect();
      const shouldDebug = DEBUG && Date.now() - lastDebugTime > DEBUG_THROTTLE;

      // Check if mouse is in editor OR up to 100px to the left (handle area)
      const isInEditorArea =
        e.clientX >= editorRect.left - 100 &&
        e.clientX <= editorRect.right &&
        e.clientY >= editorRect.top &&
        e.clientY <= editorRect.bottom;

      if (!isInEditorArea) {
        // Mouse left the editor area entirely
        if (!isHoveringRef.current && !isLockedRef.current) {
          hide();
        }
        return;
      }

      // Cancel any pending hide since we're in the editor area
      cancelHide();

      // Only look for nodes when actually over the editor content
      const isOverEditor =
        e.clientX >= editorRect.left &&
        e.clientX <= editorRect.right &&
        e.clientY >= editorRect.top &&
        e.clientY <= editorRect.bottom;

      if (isOverEditor) {
        // Offset +20px right to find actual content, not the margin
        const foundElement = getNodeAtCoords(e.clientX + 20, e.clientY, editorElement, shouldDebug);

        if (shouldDebug) {
          lastDebugTime = Date.now();
          console.log("[NodeHandle] Mouse at:", e.clientX, e.clientY, "foundElement:", foundElement?.tagName, foundElement?.className);
        }

        if (foundElement) {
          const nodeInfo = getNodePosFromElement(foundElement, shouldDebug);
          if (shouldDebug) {
            console.log("[NodeHandle] nodeInfo:", nodeInfo ? { pos: nodeInfo.pos, type: nodeInfo.node.type.name } : null);
          }
          if (nodeInfo) {
            setNodeElement(foundElement);
            setNodePos(nodeInfo.pos);
            setNode(nodeInfo.node);
            refs.setReference(foundElement);
            setVisible(true);
            return;
          }
        }
      }

      // If no node found but still in editor area, keep current state
      // (don't hide - let the user move toward the handle)
    };

    document.addEventListener("mousemove", handleMouseMove);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      cancelHide();
    };
  }, [editor, refs, hide, cancelHide, getNodePosFromElement]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
    };
  }, []);

  const handleMouseEnter = useCallback(() => {
    isHoveringRef.current = true;
    cancelHide();
  }, [cancelHide]);

  const handleMouseLeave = useCallback(() => {
    isHoveringRef.current = false;
    if (!isLockedRef.current) {
      hide();
    }
  }, [hide]);

  const contextValue = useMemo<NodeHandleContextValue>(
    () => ({
      editor,
      nodeElement,
      nodePos,
      node,
      setLocked,
      isLocked: isLockedRef.current,
      hide,
    }),
    [editor, nodeElement, nodePos, node, setLocked, hide]
  );

  if (!editor) return null;

  return (
    <NodeHandleContext.Provider value={contextValue}>
      <FloatingPortal>
        <div
          ref={refs.setFloating}
          style={{
            ...floatingStyles,
            transition: "opacity 150ms ease",
            opacity: visible && nodeElement ? 1 : 0,
            pointerEvents: visible && nodeElement ? "auto" : "none",
          }}
          className={className}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {children}
        </div>
      </FloatingPortal>
    </NodeHandleContext.Provider>
  );
}

NodeHandle.displayName = "NodeHandle";

export default NodeHandle;
