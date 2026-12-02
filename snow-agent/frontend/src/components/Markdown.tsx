import ReactMarkdown, { type Components } from "react-markdown";

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/** Allow only http(s) and mailto links; everything else (javascript:, data:, …) is dropped. */
export function safeUrl(url: string): string {
  try {
    return SAFE_PROTOCOLS.has(new URL(url, "https://placeholder.invalid").protocol) ? url : "";
  } catch {
    return "";
  }
}

const components: Components = {
  a: ({ href, children }) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-link underline">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  // Remote images would leak the user's address to third parties; show the alt text instead.
  img: ({ alt }) => <span>{alt ? `[image: ${alt}]` : ""}</span>,
};

/** Renders model and scraped text as markdown with no raw HTML, unsafe links or remote images. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown urlTransform={safeUrl} components={components} skipHtml>
        {children}
      </ReactMarkdown>
    </div>
  );
}
