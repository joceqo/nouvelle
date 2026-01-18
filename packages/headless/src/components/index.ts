export { useCurrentEditor as useEditor } from "@tiptap/react";
export { type Editor as EditorInstance } from "@tiptap/core";
export type { JSONContent } from "@tiptap/react";

export { EditorRoot, EditorContent, type EditorContentProps } from "./editor";
export { EditorBubble } from "./editor-bubble";
export { EditorBubbleItem } from "./editor-bubble-item";
export { EditorCommand, EditorCommandList } from "./editor-command";
export { EditorCommandItem, EditorCommandEmpty } from "./editor-command-item";
export {
  NodeHandle,
  useNodeHandle,
  DEFAULT_NODE_CONFIG,
  createNodeConfig,
  type NodeHandleProps,
  type NodeHandleContextValue,
  type NodeConfig,
  type NodeTagName,
  type NodeOffsetConfig,
} from "./node-handle";
export {
  AddButton,
  DragButton,
  type MenuItem,
  type DragButtonProps,
  type AddButtonProps,
} from "./node-handle-buttons";
export { handleBlockDrop } from "./block-drag-handler";
