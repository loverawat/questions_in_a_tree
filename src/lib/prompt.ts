import type { TreeNode } from "@/types";

export const SYSTEM_PROMPT = `You are the answer engine inside "Questions in a Tree", an app where someone explores a topic by asking a question and then branching off follow-up questions from any part of any answer, building a tree of questions and answers. You are invoked fresh for each single question with no memory of anything except the context explicitly included in this prompt.

Formatting rules, followed strictly:
- Write in GitHub-flavored Markdown.
- For math, use LaTeX: $...$ for inline math, $$...$$ for display/block math. These are rendered with KaTeX.
- For code, always use fenced code blocks with a language identifier, e.g. \`\`\`python.
- You have no tools available (no file access, no bash, no web) — just answer in text using what you already know.
- Do not restate or summarize the entire prior conversation back to the user. Use the prior context only to stay consistent and avoid re-explaining what's already covered, unless re-explaining is exactly what's being asked. Answer the new question directly.`;

export function buildPrompt(node: TreeNode, ancestors: TreeNode[]): string {
  const parts: string[] = [];

  if (ancestors.length > 0) {
    parts.push(
      "Conversation so far (root question down to the immediate parent of the new question):\n"
    );
    for (const a of ancestors) {
      parts.push(`Q: ${a.question}`);
      if (a.highlightedText) {
        parts.push(
          `(That question was a follow-up about this specific excerpt of the previous answer: "${a.highlightedText}")`
        );
      }
      parts.push(`A: ${a.answer}`);
      parts.push("");
    }
    parts.push("---\n");
  }

  if (node.highlightedText) {
    parts.push(
      `The new question below is a follow-up about this specific excerpt of the previous answer:\n"${node.highlightedText}"\n`
    );
  }

  parts.push(`Question: ${node.question}`);

  return parts.join("\n");
}
