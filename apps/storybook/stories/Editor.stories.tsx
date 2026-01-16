import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import {
  EditorRoot,
  EditorContent,
  EditorCommand,
  EditorCommandList,
  EditorCommandItem,
  EditorCommandEmpty,
  StarterKit,
  Placeholder,
  type JSONContent,
} from "novel";

const defaultExtensions = [
  StarterKit,
  Placeholder.configure({
    placeholder: "Type '/' for commands...",
  }),
];

const defaultContent: JSONContent = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Welcome to Novel Editor" }],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "This is a Notion-style WYSIWYG editor built with Tiptap. Try typing '/' to see the slash command menu.",
        },
      ],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "You can make text " },
        { type: "text", marks: [{ type: "bold" }], text: "bold" },
        { type: "text", text: ", " },
        { type: "text", marks: [{ type: "italic" }], text: "italic" },
        { type: "text", text: ", or " },
        { type: "text", marks: [{ type: "underline" }], text: "underlined" },
        { type: "text", text: "." },
      ],
    },
  ],
};

const BasicEditor = () => {
  const [content, setContent] = useState<JSONContent>(defaultContent);

  return (
    <div className="relative min-h-[500px] w-full max-w-screen-lg border rounded-lg bg-background">
      <EditorRoot>
        <EditorContent
          extensions={defaultExtensions}
          initialContent={content}
          onUpdate={({ editor }) => {
            setContent(editor.getJSON());
          }}
          className="prose prose-lg dark:prose-invert prose-headings:font-title font-default focus:outline-none max-w-full"
        />
      </EditorRoot>
    </div>
  );
};

const meta: Meta = {
  title: "Novel/Editor",
  component: BasicEditor,
  parameters: {
    layout: "centered",
  },
  tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  render: () => {
    const [content, setContent] = useState<JSONContent>({
      type: "doc",
      content: [{ type: "paragraph" }],
    });

    return (
      <div className="relative min-h-[500px] w-full max-w-screen-lg border rounded-lg bg-background">
        <EditorRoot>
          <EditorContent
            extensions={defaultExtensions}
            initialContent={content}
            onUpdate={({ editor }) => {
              setContent(editor.getJSON());
            }}
            className="prose prose-lg dark:prose-invert prose-headings:font-title font-default focus:outline-none max-w-full"
          />
        </EditorRoot>
      </div>
    );
  },
};

export const WithSlashCommand: Story = {
  render: () => {
    const [content, setContent] = useState<JSONContent>({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Type '/' to see available commands..." }],
        },
      ],
    });

    return (
      <div className="relative min-h-[500px] w-full max-w-screen-lg border rounded-lg bg-background">
        <EditorRoot>
          <EditorContent
            extensions={defaultExtensions}
            initialContent={content}
            onUpdate={({ editor }) => {
              setContent(editor.getJSON());
            }}
            className="prose prose-lg dark:prose-invert prose-headings:font-title font-default focus:outline-none max-w-full"
          >
            <EditorCommand className="z-50 h-auto max-h-[330px] overflow-y-auto rounded-md border border-muted bg-background px-1 py-2 shadow-md transition-all">
              <EditorCommandEmpty className="px-2 text-muted-foreground">
                No results
              </EditorCommandEmpty>
              <EditorCommandList>
                <EditorCommandItem
                  value="heading1"
                  onCommand={() => {}}
                  className="flex w-full items-center space-x-2 rounded-md px-2 py-1 text-left text-sm hover:bg-accent"
                >
                  <span>Heading 1</span>
                </EditorCommandItem>
                <EditorCommandItem
                  value="heading2"
                  onCommand={() => {}}
                  className="flex w-full items-center space-x-2 rounded-md px-2 py-1 text-left text-sm hover:bg-accent"
                >
                  <span>Heading 2</span>
                </EditorCommandItem>
                <EditorCommandItem
                  value="bullet-list"
                  onCommand={() => {}}
                  className="flex w-full items-center space-x-2 rounded-md px-2 py-1 text-left text-sm hover:bg-accent"
                >
                  <span>Bullet List</span>
                </EditorCommandItem>
              </EditorCommandList>
            </EditorCommand>
          </EditorContent>
        </EditorRoot>
      </div>
    );
  },
};
