import type { ProjectFiles } from "../types";

/**
 * Check if a project is a frontend project (React, Vue, vanilla HTML/JS)
 */
export function isFrontendProject(files: ProjectFiles): boolean {
  const fileNames = Object.keys(files);

  // Has index.html or similar entry point
  const hasHtml = fileNames.some(
    (f) => f.endsWith(".html") || f.endsWith(".htm")
  );

  // Has React/Vue/Svelte files
  const hasFramework = fileNames.some(
    (f) =>
      f.endsWith(".jsx") ||
      f.endsWith(".tsx") ||
      f.endsWith(".vue") ||
      f.endsWith(".svelte")
  );

  // Has package.json with frontend dependencies
  const packageJson = files["package.json"];
  if (packageJson) {
    try {
      const pkg = JSON.parse(packageJson.content);
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps.react || deps.vue || deps.svelte || deps.vite) {
        return true;
      }
    } catch {
      // Invalid JSON
    }
  }

  return hasHtml || hasFramework;
}

/**
 * Check if a file is executable (backend/CLI language)
 */
export function isExecutableFile(fileName: string): boolean {
  const extension = fileName.split(".").pop()?.toLowerCase() || "";
  const executableExtensions = [
    "py",
    "rb",
    "go",
    "rs",
    "java",
    "c",
    "cpp",
    "cs",
    "swift",
    "kt",
    "php",
    "pl",
    "sh",
    "bash",
  ];
  return executableExtensions.includes(extension);
}

/**
 * Find the entry point file for execution
 */
export function findEntryPoint(fileNames: string[]): string | null {
  // Common entry point patterns
  const patterns = [
    /^main\.(py|go|rs|c|cpp|java|rb|swift|kt)$/,
    /^index\.(py|js|ts)$/,
    /^app\.(py|rb)$/,
    /^program\.(cs)$/,
    /^[A-Z]\w+\.java$/, // Java class files
  ];

  for (const pattern of patterns) {
    const match = fileNames.find((f) => pattern.test(f));
    if (match) return match;
  }

  // Return first executable file
  return fileNames.find((f) => isExecutableFile(f)) || null;
}

/**
 * Get file icon based on extension/name
 */
export function getFileIcon(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() || "";
  const name = fileName.toLowerCase();

  // Special file names
  if (name === "package.json") return "📦";
  if (name === "tsconfig.json") return "⚙️";
  if (name === "vite.config.js" || name === "vite.config.ts") return "⚡";
  if (name.includes("readme")) return "📖";
  if (name.includes("license")) return "📄";
  if (name.startsWith(".")) return "⚙️";

  // By extension
  const icons: Record<string, string> = {
    js: "📜",
    jsx: "⚛️",
    ts: "📘",
    tsx: "⚛️",
    html: "🌐",
    css: "🎨",
    scss: "🎨",
    less: "🎨",
    json: "📋",
    md: "📝",
    py: "🐍",
    rb: "💎",
    go: "🐹",
    rs: "🦀",
    java: "☕",
    c: "©️",
    cpp: "➕",
    cs: "🎯",
    php: "🐘",
    swift: "🐦",
    kt: "🎯",
    vue: "💚",
    svelte: "🧡",
    sql: "🗃️",
    sh: "🖥️",
    bash: "🖥️",
    yml: "📋",
    yaml: "📋",
    xml: "📰",
    svg: "🖼️",
    png: "🖼️",
    jpg: "🖼️",
    gif: "🖼️",
  };

  return icons[extension] || "📄";
}

/**
 * Get the language name for display in the editor
 */
export function getLanguageDisplayName(language: string): string {
  const names: Record<string, string> = {
    javascript: "JavaScript",
    typescript: "TypeScript",
    jsx: "React JSX",
    tsx: "React TSX",
    html: "HTML",
    css: "CSS",
    scss: "SCSS",
    less: "Less",
    json: "JSON",
    markdown: "Markdown",
    python: "Python",
    ruby: "Ruby",
    go: "Go",
    rust: "Rust",
    java: "Java",
    c: "C",
    cpp: "C++",
    csharp: "C#",
    php: "PHP",
    swift: "Swift",
    kotlin: "Kotlin",
    vue: "Vue",
    svelte: "Svelte",
    sql: "SQL",
    bash: "Bash",
    yaml: "YAML",
    xml: "XML",
    plaintext: "Plain Text",
  };
  return names[language] || language;
}

/**
 * Sort files for display (folders first, then alphabetically)
 */
export function sortFiles(fileNames: string[]): string[] {
  return [...fileNames].sort((a, b) => {
    const aIsFolder = a.includes("/");
    const bIsFolder = b.includes("/");

    // Folders first
    if (aIsFolder && !bIsFolder) return -1;
    if (!aIsFolder && bIsFolder) return 1;

    // Special files at top
    const specialFiles = ["index.html", "package.json", "README.md"];
    const aIsSpecial = specialFiles.includes(a);
    const bIsSpecial = specialFiles.includes(b);

    if (aIsSpecial && !bIsSpecial) return -1;
    if (!aIsSpecial && bIsSpecial) return 1;

    // Alphabetically
    return a.localeCompare(b);
  });
}
