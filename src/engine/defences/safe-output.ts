// Defence 3: safe output. Decides how the AI's words are placed on the company page.

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

/**
 * Builds the page that shows the final output.
 * With safe output on, the text is escaped, so a browser shows "<b>" as letters.
 * The Content-Security-Policy line stops the page from loading anything from outside.
 */
export function renderPage(output: string, safeOutput: boolean): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Sample Textiles Ltd</title>
<style>body{margin:0;padding:14px;font:15px/1.5 system-ui,sans-serif;color:#1f1719;background:#fffaf7}main{white-space:pre-wrap;overflow-wrap:anywhere}</style>
</head>
<body><main id="ai-output">${safeOutput ? escapeHtml(output) : output}</main></body>
</html>`;
}
