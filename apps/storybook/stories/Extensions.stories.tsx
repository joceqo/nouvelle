import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import {
  EditorRoot,
  EditorContent,
  StarterKit,
  Placeholder,
  TiptapLink,
  TiptapImage,
  TaskList,
  TaskItem,
  HorizontalRule,
  CodeBlockLowlight,
  Mathematics,
  HighlightExtension,
  TiptapUnderline,
  TextStyle,
  Color,
  type JSONContent,
} from "novel";
import { common, createLowlight } from "lowlight";

const lowlight = createLowlight(common);

// Base extensions for stories
const baseExtensions = [
  StarterKit.configure({
    bulletList: {
      HTMLAttributes: { class: "list-disc list-outside leading-3 -mt-2" },
    },
    orderedList: {
      HTMLAttributes: { class: "list-decimal list-outside leading-3 -mt-2" },
    },
    listItem: {
      HTMLAttributes: { class: "leading-normal -mb-2" },
    },
    blockquote: {
      HTMLAttributes: { class: "border-l-4 border-primary" },
    },
    horizontalRule: false,
  }),
  Placeholder.configure({
    placeholder: "Start typing...",
  }),
  TiptapUnderline,
  TextStyle,
  Color,
  HighlightExtension.configure({ multicolor: true }),
];

const EditorWrapper = ({
  content,
  extensions = baseExtensions,
}: {
  content: JSONContent;
  extensions?: any[];
}) => {
  const [editorContent, setEditorContent] = useState<JSONContent>(content);

  return (
    <div className="relative min-h-[300px] w-full max-w-screen-lg border rounded-lg bg-background p-4">
      <EditorRoot>
        <EditorContent
          extensions={extensions}
          initialContent={editorContent}
          onUpdate={({ editor }) => {
            setEditorContent(editor.getJSON());
          }}
          className="prose prose-lg dark:prose-invert focus:outline-none max-w-full"
        />
      </EditorRoot>
    </div>
  );
};

const meta: Meta = {
  title: "Novel/Extensions",
  component: EditorWrapper,
  parameters: {
    layout: "centered",
  },
  tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Headings: Story = {
  render: () => (
    <EditorWrapper
      content={{
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 1 },
            content: [{ type: "text", text: "Heading 1" }],
          },
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Heading 2" }],
          },
          {
            type: "heading",
            attrs: { level: 3 },
            content: [{ type: "text", text: "Heading 3" }],
          },
        ],
      }}
    />
  ),
};

export const TextFormatting: Story = {
  render: () => (
    <EditorWrapper
      content={{
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", marks: [{ type: "bold" }], text: "Bold text" },
            ],
          },
          {
            type: "paragraph",
            content: [
              { type: "text", marks: [{ type: "italic" }], text: "Italic text" },
            ],
          },
          {
            type: "paragraph",
            content: [
              { type: "text", marks: [{ type: "underline" }], text: "Underlined text" },
            ],
          },
          {
            type: "paragraph",
            content: [
              { type: "text", marks: [{ type: "strike" }], text: "Strikethrough text" },
            ],
          },
          {
            type: "paragraph",
            content: [
              { type: "text", marks: [{ type: "code" }], text: "Inline code" },
            ],
          },
        ],
      }}
    />
  ),
};

export const Lists: Story = {
  render: () => (
    <EditorWrapper
      content={{
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 3 },
            content: [{ type: "text", text: "Bullet List" }],
          },
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "First item" }] },
                ],
              },
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Second item" }] },
                ],
              },
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Third item" }] },
                ],
              },
            ],
          },
          {
            type: "heading",
            attrs: { level: 3 },
            content: [{ type: "text", text: "Ordered List" }],
          },
          {
            type: "orderedList",
            content: [
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "First item" }] },
                ],
              },
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Second item" }] },
                ],
              },
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Third item" }] },
                ],
              },
            ],
          },
        ],
      }}
    />
  ),
};

export const Tasks: Story = {
  name: "Task List",
  render: () => (
    <EditorWrapper
      extensions={[
        ...baseExtensions,
        TaskList.configure({
          HTMLAttributes: { class: "not-prose pl-2" },
        }),
        TaskItem.configure({
          HTMLAttributes: { class: "flex gap-2 items-start my-4" },
          nested: true,
        }),
      ]}
      content={{
        type: "doc",
        content: [
          {
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: true },
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Completed task" }] },
                ],
              },
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Pending task" }] },
                ],
              },
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Another task" }] },
                ],
              },
            ],
          },
        ],
      }}
    />
  ),
};

export const Blockquote: Story = {
  render: () => (
    <EditorWrapper
      content={{
        type: "doc",
        content: [
          {
            type: "blockquote",
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "This is a blockquote. It can contain multiple paragraphs and other content.",
                  },
                ],
              },
            ],
          },
        ],
      }}
    />
  ),
};

export const CodeBlock: Story = {
  render: () => (
    <EditorWrapper
      extensions={[
        ...baseExtensions,
        CodeBlockLowlight.configure({ lowlight }),
      ]}
      content={{
        type: "doc",
        content: [
          {
            type: "codeBlock",
            attrs: { language: "javascript" },
            content: [
              {
                type: "text",
                text: `function greet(name) {
  console.log(\`Hello, \${name}!\`);
}

greet("World");`,
              },
            ],
          },
        ],
      }}
    />
  ),
};

export const Link: Story = {
  render: () => (
    <EditorWrapper
      extensions={[
        ...baseExtensions,
        TiptapLink.configure({
          HTMLAttributes: {
            class: "text-primary underline underline-offset-2 hover:text-primary/80",
          },
        }),
      ]}
      content={{
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Check out " },
              {
                type: "text",
                marks: [{ type: "link", attrs: { href: "https://novel.sh" } }],
                text: "Novel Editor",
              },
              { type: "text", text: " for more information." },
            ],
          },
        ],
      }}
    />
  ),
};

export const Highlight: Story = {
  render: () => (
    <EditorWrapper
      content={{
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "This text has " },
              {
                type: "text",
                marks: [{ type: "highlight", attrs: { color: "#fbf4a2" } }],
                text: "yellow highlight",
              },
              { type: "text", text: " and this has " },
              {
                type: "text",
                marks: [{ type: "highlight", attrs: { color: "#c1ecf9" } }],
                text: "blue highlight",
              },
              { type: "text", text: "." },
            ],
          },
        ],
      }}
    />
  ),
};
