import { useEffect } from "react";

/**
 * Set the document title and, for private pages, a robots noindex tag.
 * Link previews stay generic because index.html never contains gift content.
 */
export function useDocumentMeta(title: string, noindex = false): void {
  useEffect(() => {
    document.title = title;
    let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (noindex) {
      if (!robots) {
        robots = document.createElement("meta");
        robots.name = "robots";
        document.head.appendChild(robots);
      }
      robots.content = "noindex, nofollow";
    } else if (robots) {
      robots.remove();
    }
  }, [title, noindex]);
}
