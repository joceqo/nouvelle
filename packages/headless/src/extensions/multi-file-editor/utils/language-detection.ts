/**
 * Language detection utilities
 * Uses highlight.js for auto-detection from code content
 */

import hljs from "highlight.js";

// Map highlight.js language names to CodeMirror language IDs
const hljsToCodeMirror: Record<string, string> = {
  javascript: "javascript",
  typescript: "typescript",
  python: "python",
  java: "java",
  cpp: "cpp",
  c: "c",
  csharp: "csharp",
  go: "go",
  rust: "rust",
  ruby: "ruby",
  php: "php",
  swift: "swift",
  kotlin: "kotlin",
  scala: "scala",
  html: "html",
  xml: "xml",
  css: "css",
  scss: "sass",
  less: "less",
  json: "json",
  yaml: "yaml",
  markdown: "markdown",
  sql: "sql",
  bash: "bash",
  shell: "bash",
  powershell: "powershell",
  dockerfile: "dockerfile",
};

/**
 * Detect programming language from code content
 * Uses highlight.js highlightAuto for detection
 */
export async function detectLanguage(code: string): Promise<string> {
  return detectLanguageSync(code);
}

/**
 * Synchronous language detection using highlight.js
 */
export function detectLanguageSync(code: string): string {
  if (!code.trim()) return "plaintext";

  try {
    const result = hljs.highlightAuto(code);
    if (result.language && result.relevance > 5) {
      return hljsToCodeMirror[result.language] || result.language;
    }
  } catch {
    // Fall through to heuristics
  }

  // Fallback to heuristics for edge cases
  return detectLanguageHeuristic(code);
}

/**
 * Simple heuristic-based language detection
 * Used as fallback when lang-detector is not available
 */
export function detectLanguageHeuristic(code: string): string {
  const trimmed = code.trim();

  // Check for common patterns
  if (trimmed.startsWith("<!DOCTYPE html") || trimmed.startsWith("<html")) {
    return "html";
  }

  if (trimmed.startsWith("<?php")) {
    return "php";
  }

  if (trimmed.startsWith("#!/bin/bash") || trimmed.startsWith("#!/bin/sh")) {
    return "bash";
  }

  if (trimmed.startsWith("#!/usr/bin/env python") || trimmed.startsWith("#!/usr/bin/python")) {
    return "python";
  }

  // Check for JSX/React patterns
  if (
    /import\s+React|from\s+['"]react['"]|<[A-Z][a-zA-Z]*[\s/>]|<\/[A-Z]/.test(code)
  ) {
    return code.includes(": ") && /:\s*(string|number|boolean|JSX|React)/.test(code)
      ? "tsx"
      : "jsx";
  }

  // Check for TypeScript patterns
  if (
    /:\s*(string|number|boolean|any|void|never|unknown)\b/.test(code) ||
    /interface\s+\w+\s*\{/.test(code) ||
    /type\s+\w+\s*=/.test(code) ||
    /<\w+>/.test(code) // Generic types
  ) {
    return "typescript";
  }

  // Check for Python patterns
  if (
    /def\s+\w+\s*\(/.test(code) ||
    /import\s+\w+|from\s+\w+\s+import/.test(code) ||
    /if\s+__name__\s*==/.test(code) ||
    /print\s*\(/.test(code)
  ) {
    return "python";
  }

  // Check for Rust patterns
  if (
    /fn\s+\w+\s*\(/.test(code) ||
    /let\s+mut\s+/.test(code) ||
    /use\s+std::/.test(code) ||
    /impl\s+\w+/.test(code)
  ) {
    return "rust";
  }

  // Check for Go patterns
  if (
    /func\s+\w+\s*\(/.test(code) ||
    /package\s+\w+/.test(code) ||
    /import\s+\(/.test(code) ||
    /fmt\.Print/.test(code)
  ) {
    return "go";
  }

  // Check for C/C++ patterns
  if (
    /#include\s*</.test(code) ||
    /int\s+main\s*\(/.test(code) ||
    /printf\s*\(/.test(code)
  ) {
    // Check for C++ specific patterns
    if (
      /std::/.test(code) ||
      /cout\s*<</.test(code) ||
      /class\s+\w+\s*\{/.test(code) ||
      /nullptr/.test(code)
    ) {
      return "cpp";
    }
    return "c";
  }

  // Check for Java patterns
  if (
    /public\s+class\s+\w+/.test(code) ||
    /public\s+static\s+void\s+main/.test(code) ||
    /System\.out\.print/.test(code)
  ) {
    return "java";
  }

  // Check for Ruby patterns
  if (
    /def\s+\w+/.test(code) && /end\b/.test(code) ||
    /puts\s+/.test(code) ||
    /require\s+['"]/.test(code)
  ) {
    return "ruby";
  }

  // Check for CSS patterns
  if (
    /\{[\s\S]*?:[\s\S]*?;[\s\S]*?\}/.test(code) &&
    /@media|@import|@keyframes|:root|\.[\w-]+\s*\{|#[\w-]+\s*\{/.test(code)
  ) {
    return "css";
  }

  // Check for JSON patterns
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      JSON.parse(code);
      return "json";
    } catch {
      // Not valid JSON
    }
  }

  // Check for JavaScript patterns (generic, should be last)
  if (
    /console\.log\s*\(/.test(code) ||
    /const\s+\w+\s*=/.test(code) ||
    /let\s+\w+\s*=/.test(code) ||
    /function\s+\w+\s*\(/.test(code) ||
    /=>\s*\{/.test(code) ||
    /export\s+(default|const|function)/.test(code)
  ) {
    return "javascript";
  }

  return "plaintext";
}
