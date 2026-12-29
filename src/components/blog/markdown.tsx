import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";

/**
 * Blog body renderer. react-markdown never emits raw HTML (no rehype-raw),
 * so stored markdown cannot inject scripts into the page. Code blocks keep
 * their LTR direction and the same prose styles as lessons.
 *
 * Heading ids are positional (`ch-1`, `ch-2`, …) in document order — the
 * exact scheme `extractToc` (src/content/blog-articles/types.ts) uses, so
 * the sticky table of contents always points at the right heading. The ids
 * are assigned by a rehype transform over the hast tree (pure, per-render),
 * not by mutating render-scope state.
 */
interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function headingIdsPlugin() {
  return (tree: HastNode) => {
    let counter = 0;
    const walk = (node: HastNode) => {
      if (node.type === "element" && (node.tagName === "h2" || node.tagName === "h3")) {
        counter += 1;
        node.properties = { ...(node.properties ?? {}), id: `ch-${counter}` };
      }
      for (const child of node.children ?? []) walk(child);
    };
    walk(tree);
  };
}

export function BlogMarkdown({ children }: { children: string }) {
  return (
    <div className="lesson-prose">
      <ReactMarkdown
        rehypePlugins={[headingIdsPlugin as never]}
        components={{
          table: ({ children: node }: { children?: ReactNode }) => (
            <div className="overflow-x-auto">
              <table>{node}</table>
            </div>
          ),
          a: ({ children: node, href }: { children?: ReactNode; href?: string }) => (
            <a href={href} target={href && /^https?:\/\//.test(href) ? "_blank" : undefined} rel="noreferrer">
              {node}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
