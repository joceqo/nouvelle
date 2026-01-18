import type { MarkdownStorage } from "tiptap-markdown";
import type { EditorInstance } from "../components";

type EditorWithMarkdown = EditorInstance & {
  storage: { markdown: MarkdownStorage };
};

export function isValidUrl(url: string) {
  try {
    new URL(url);
    return true;
  } catch (_e) {
    return false;
  }
}

export function getUrlFromString(str: string) {
  if (isValidUrl(str)) return str;
  try {
    if (str.includes(".") && !str.includes(" ")) {
      return new URL(`https://${str}`).toString();
    }
  } catch (_e) {
    return null;
  }
}

// Get the text before a given position in markdown format
export const getPrevText = (editor: EditorInstance, position: number) => {
  const editorWithMd = editor as EditorWithMarkdown;
  const markdown = editorWithMd.storage.markdown.getMarkdown();
  const totalLength = editor.state.doc.content.size;
  const ratio = position / totalLength;
  return markdown.slice(0, Math.floor(markdown.length * ratio));
};

// Get all content from the editor in markdown format
export const getAllContent = (editor: EditorInstance) => {
  return (editor as EditorWithMarkdown).storage.markdown.getMarkdown();
};

// Whisper transcription utilities
export * from "./whisper-preload";
export * from "./use-whisper-transcription";
export * from "./media-capture";
