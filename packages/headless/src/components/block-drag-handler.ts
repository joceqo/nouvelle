import type { EditorView } from "@tiptap/pm/view";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";

/**
 * Handle drop events for block nodes dragged via NodeHandle/DragButton
 * This processes the custom "application/prosemirror-node" data set during drag
 */
export function handleBlockDrop(
  view: EditorView,
  event: DragEvent,
  _slice: unknown,
  moved: boolean
): boolean {
  // Only handle if we have our custom data type
  const nodeData = event.dataTransfer?.getData("application/prosemirror-node");
  if (!nodeData) {
    console.log("[handleBlockDrop] No prosemirror-node data, skipping");
    return false;
  }

  console.log("[handleBlockDrop] Processing block drop", { moved });

  try {
    const { pos: sourcePos, node: nodeJson } = JSON.parse(nodeData);
    console.log("[handleBlockDrop] Source pos:", sourcePos, "Node type:", nodeJson.type);

    // Get drop position
    const dropPos = view.posAtCoords({ left: event.clientX, top: event.clientY });
    if (!dropPos) {
      console.log("[handleBlockDrop] Could not determine drop position");
      return false;
    }

    console.log("[handleBlockDrop] Drop pos:", dropPos.pos, "inside:", dropPos.inside);

    const { state, dispatch } = view;
    const { tr, schema } = state;

    // Recreate the node from JSON
    const node = schema.nodeFromJSON(nodeJson);
    if (!node) {
      console.log("[handleBlockDrop] Could not recreate node from JSON");
      return false;
    }

    // Get the source node from the document to get its actual size
    const sourceNode = state.doc.nodeAt(sourcePos);
    if (!sourceNode) {
      console.log("[handleBlockDrop] Source node not found at pos:", sourcePos);
      return false;
    }

    const sourceNodeSize = sourceNode.nodeSize;
    console.log("[handleBlockDrop] Source node size:", sourceNodeSize);

    // Find the target position - resolve to get block boundaries
    let targetPos = dropPos.pos;
    const $target = state.doc.resolve(targetPos);

    // Find the nearest block boundary for insertion
    // If we're inside a block, insert after it
    if ($target.parent.isBlock && $target.parent !== state.doc) {
      targetPos = $target.after($target.depth);
    }

    console.log("[handleBlockDrop] Adjusted target pos:", targetPos);

    // Prevent dropping at the same position
    if (targetPos >= sourcePos && targetPos <= sourcePos + sourceNodeSize) {
      console.log("[handleBlockDrop] Drop position is within source node, ignoring");
      return true;
    }

    // Adjust target position if it's after the source (since we'll delete source first)
    let adjustedTargetPos = targetPos;
    if (targetPos > sourcePos) {
      adjustedTargetPos = targetPos - sourceNodeSize;
    }

    // Delete the source node first
    tr.delete(sourcePos, sourcePos + sourceNodeSize);

    // Insert at the adjusted target position
    tr.insert(adjustedTargetPos, node);

    // Set selection to the moved node
    const $pos = tr.doc.resolve(adjustedTargetPos);
    const nodeAtPos = tr.doc.nodeAt(adjustedTargetPos);
    if (nodeAtPos) {
      // Try node selection for atom nodes, text selection otherwise
      try {
        tr.setSelection(NodeSelection.create(tr.doc, adjustedTargetPos));
      } catch {
        tr.setSelection(TextSelection.near($pos));
      }
    } else {
      tr.setSelection(TextSelection.near($pos));
    }

    console.log("[handleBlockDrop] Dispatching transaction");
    dispatch(tr);

    event.preventDefault();
    return true;
  } catch (err) {
    console.error("[handleBlockDrop] Error:", err);
    return false;
  }
}
