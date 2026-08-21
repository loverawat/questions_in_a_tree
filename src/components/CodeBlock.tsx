"use client";

import { isValidElement, useState, type ReactNode } from "react";

function extractLang(children: ReactNode): string {
  if (isValidElement(children)) {
    const props = children.props as { className?: string };
    const match = props.className?.match(/language-(\w+)/);
    if (match) return match[1];
  }
  return "text";
}

function extractText(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode };
    return extractText(props.children);
  }
  return "";
}

export function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const lang = extractLang(children);
  const code = extractText(children);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // clipboard unavailable, ignore
    }
  };

  return (
    <div className="code-block">
      <div className="code-block-header">
        <span>{lang}</span>
        <button type="button" className="code-copy-btn" onClick={onCopy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="hljs">{children}</pre>
    </div>
  );
}
