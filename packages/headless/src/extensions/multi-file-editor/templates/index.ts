import type { ProjectFiles, TemplateType } from "../types";

/**
 * React template with Vite
 */
export const reactTemplate: ProjectFiles = {
  "index.html": {
    content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>React App</title>
    <link rel="stylesheet" href="/src/index.css" />
    <script>
      // Capture runtime errors and send to parent
      window.onerror = function(message, source, lineno, colno, error) {
        window.parent.postMessage({
          type: 'runtime-error',
          error: message + (lineno ? ' (line ' + lineno + ')' : '')
        }, '*');
        return false;
      };
      window.addEventListener('unhandledrejection', function(event) {
        window.parent.postMessage({
          type: 'runtime-error',
          error: 'Unhandled Promise: ' + (event.reason?.message || event.reason || 'Unknown error')
        }, '*');
      });
    </script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/index.jsx"></script>
  </body>
</html>`,
    language: "html",
  },
  "src/index.jsx": {
    content: `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,
    language: "jsx",
  },
  "src/App.jsx": {
    content: `import React, { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <div className="app">
      <h1>Hello, World!</h1>
      <p>Count: {count}</p>
      <button onClick={() => setCount(c => c + 1)}>
        Increment
      </button>
    </div>
  );
}`,
    language: "jsx",
  },
  "src/index.css": {
    content: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #1a1a2e;
  color: #eee;
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
}

.app {
  text-align: center;
  padding: 2rem;
}

h1 {
  margin-bottom: 1rem;
  color: #fff;
}

button {
  background: #6366f1;
  color: white;
  border: none;
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  font-size: 1rem;
  cursor: pointer;
  transition: background 0.2s;
}

button:hover {
  background: #4f46e5;
}

p {
  margin-bottom: 1rem;
  font-size: 1.25rem;
}`,
    language: "css",
  },
  "package.json": {
    content: JSON.stringify(
      {
        name: "react-app",
        version: "1.0.0",
        type: "module",
        scripts: {
          dev: "vite",
          build: "vite build",
        },
        dependencies: {
          react: "^18.2.0",
          "react-dom": "^18.2.0",
        },
        devDependencies: {
          vite: "^5.0.0",
          "@vitejs/plugin-react": "^4.2.0",
        },
      },
      null,
      2
    ),
    language: "json",
  },
  "vite.config.js": {
    content: `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
  },
});`,
    language: "javascript",
  },
};

/**
 * Vanilla JavaScript template
 */
export const vanillaTemplate: ProjectFiles = {
  "index.html": {
    content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Vanilla JS App</title>
    <link rel="stylesheet" href="/style.css" />
  </head>
  <body>
    <div id="app">
      <h1>Hello, World!</h1>
      <p>Count: <span id="count">0</span></p>
      <button id="increment">Increment</button>
    </div>
    <script type="module" src="/main.js"></script>
  </body>
</html>`,
    language: "html",
  },
  "main.js": {
    content: `let count = 0;

const countEl = document.getElementById('count');
const button = document.getElementById('increment');

button.addEventListener('click', () => {
  count++;
  countEl.textContent = count;
});

console.log('App initialized!');`,
    language: "javascript",
  },
  "style.css": {
    content: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #1a1a2e;
  color: #eee;
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
}

#app {
  text-align: center;
  padding: 2rem;
}

h1 {
  margin-bottom: 1rem;
}

button {
  background: #6366f1;
  color: white;
  border: none;
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  font-size: 1rem;
  cursor: pointer;
}

button:hover {
  background: #4f46e5;
}

p {
  margin-bottom: 1rem;
  font-size: 1.25rem;
}`,
    language: "css",
  },
  "package.json": {
    content: JSON.stringify(
      {
        name: "vanilla-app",
        version: "1.0.0",
        type: "module",
        scripts: {
          dev: "vite",
          build: "vite build",
        },
        devDependencies: {
          vite: "^5.0.0",
        },
      },
      null,
      2
    ),
    language: "json",
  },
};

/**
 * TypeScript template
 */
export const typescriptTemplate: ProjectFiles = {
  "index.html": {
    content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TypeScript App</title>
    <link rel="stylesheet" href="/style.css" />
  </head>
  <body>
    <div id="app">
      <h1>Hello, TypeScript!</h1>
      <p>Count: <span id="count">0</span></p>
      <button id="increment">Increment</button>
    </div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>`,
    language: "html",
  },
  "src/main.ts": {
    content: `interface AppState {
  count: number;
}

const state: AppState = {
  count: 0,
};

function render(): void {
  const countEl = document.getElementById('count');
  if (countEl) {
    countEl.textContent = String(state.count);
  }
}

function increment(): void {
  state.count++;
  render();
}

document.getElementById('increment')?.addEventListener('click', increment);

console.log('TypeScript app initialized!');`,
    language: "typescript",
  },
  "style.css": {
    content: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #1a1a2e;
  color: #eee;
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
}

#app {
  text-align: center;
  padding: 2rem;
}

h1 {
  margin-bottom: 1rem;
  color: #3b82f6;
}

button {
  background: #6366f1;
  color: white;
  border: none;
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  font-size: 1rem;
  cursor: pointer;
}

button:hover {
  background: #4f46e5;
}

p {
  margin-bottom: 1rem;
  font-size: 1.25rem;
}`,
    language: "css",
  },
  "package.json": {
    content: JSON.stringify(
      {
        name: "typescript-app",
        version: "1.0.0",
        type: "module",
        scripts: {
          dev: "vite",
          build: "vite build",
        },
        devDependencies: {
          vite: "^5.0.0",
          typescript: "^5.3.0",
        },
      },
      null,
      2
    ),
    language: "json",
  },
  "tsconfig.json": {
    content: JSON.stringify(
      {
        compilerOptions: {
          target: "ES2020",
          module: "ESNext",
          moduleResolution: "bundler",
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true,
          forceConsistentCasingInFileNames: true,
        },
        include: ["src"],
      },
      null,
      2
    ),
    language: "json",
  },
};

/**
 * Empty template
 */
export const emptyTemplate: ProjectFiles = {
  "index.html": {
    content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>My App</title>
  </head>
  <body>
    <h1>Hello, World!</h1>
  </body>
</html>`,
    language: "html",
  },
};

/**
 * All templates mapped by type
 */
export const TEMPLATES: Record<TemplateType, ProjectFiles> = {
  react: reactTemplate,
  vanilla: vanillaTemplate,
  typescript: typescriptTemplate,
  empty: emptyTemplate,
};

/**
 * Get file extension to language mapping
 */
export function getLanguageFromExtension(extension: string): string {
  const map: Record<string, string> = {
    js: "javascript",
    jsx: "jsx",
    ts: "typescript",
    tsx: "tsx",
    html: "html",
    css: "css",
    scss: "scss",
    less: "less",
    json: "json",
    md: "markdown",
    py: "python",
    rb: "ruby",
    go: "go",
    rs: "rust",
    java: "java",
    c: "c",
    cpp: "cpp",
    h: "c",
    hpp: "cpp",
    cs: "csharp",
    php: "php",
    swift: "swift",
    kt: "kotlin",
    sql: "sql",
    yaml: "yaml",
    yml: "yaml",
    xml: "xml",
    sh: "bash",
    bash: "bash",
    vue: "vue",
    svelte: "svelte",
  };
  return map[extension.toLowerCase()] || "plaintext";
}

/**
 * Get default content for a new file based on language
 */
export function getDefaultContent(language: string): string {
  const defaults: Record<string, string> = {
    javascript: "// New JavaScript file\n",
    typescript: "// New TypeScript file\n",
    jsx: "export default function Component() {\n  return <div>Hello</div>;\n}\n",
    tsx: "export default function Component(): JSX.Element {\n  return <div>Hello</div>;\n}\n",
    html: "<!DOCTYPE html>\n<html>\n<head>\n  <title>Title</title>\n</head>\n<body>\n  \n</body>\n</html>\n",
    css: "/* New CSS file */\n",
    json: "{\n  \n}\n",
    python: "# New Python file\n",
    rust: "fn main() {\n    println!(\"Hello, world!\");\n}\n",
    go: "package main\n\nfunc main() {\n\t\n}\n",
  };
  return defaults[language] || "";
}
