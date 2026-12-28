import ReactMarkdown from "react-markdown";

/**
 * Blog body renderer. react-markdown never emits raw HTML (no rehype-raw),
 * so stored markdown cannot inject scripts into the page. Code blocks keep
 * their LTR direction and the same prose styles as lessons.
 */
export function BlogMarkdown({ children }: { children: string }) {
  return (
    <div className="lesson-prose">
      <ReactMarkdown>{children}</ReactMarkdown>
    </div>
  );
}
