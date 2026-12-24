import parse, {
  type Element,
  type HTMLReactParserOptions,
} from "html-react-parser";
import Image from "next/image";
import { CONTENT_IMAGE_SIZES } from "@/app/(blog)/lib/content-image-sizes";
import type { MediaRecord as MediaEntity } from "@/features/media/types/media.record";
import { PhotoSwipeClient } from "@/components/PhotoSwipe";
import { sanitizeRichText } from "@/lib/security/sanitize-html";

interface Props {
  html?: string;
  images?: MediaEntity[];
  prioritizeOpeningImage?: boolean;
}

// Match one opening image, not the first image after a prose block or a missing image.
function isOpeningImage(image: Element): boolean {
  let node: Element["parent"] = image;
  while (node) {
    for (let previous = node.prev; previous; previous = previous.prev) {
      if (previous.type === "comment") continue;
      if (previous.type === "text" && !previous.data.trim()) continue;
      return false;
    }
    node = node.parent;
    if (
      node?.type === "tag" &&
      !["p", "div", "figure", "span"].includes(node.name)
    ) {
      return false;
    }
  }
  return true;
}

export function RichText({
  html,
  images = [],
  prioritizeOpeningImage = false,
}: Props) {
  if (!html) return null;

  const imageByUrl = new Map<string, MediaEntity>();
  for (const image of images) {
    const url = image.url;
    if (!imageByUrl.has(url)) imageByUrl.set(url, image);
  }

  const options: HTMLReactParserOptions = {
    replace(domNode) {
      if (domNode.type === "tag" && domNode.name === "img") {
        const { src, alt: authoredAlt } = domNode.attribs;
        if (src === undefined) return null;
        const image = imageByUrl.get(src);
        if (!image || image.width == null || image.height == null) return null;
        const alt = authoredAlt ?? image.name;
        return (
          <a
            key={image.key}
            href={src}
            aria-label={alt.trim() ? undefined : image.name.trim() || src}
            data-pswp-width={image.width}
            data-pswp-height={image.height}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Image
              src={image.url}
              preload={prioritizeOpeningImage && isOpeningImage(domNode)}
              alt={alt}
              width={image.width}
              height={image.height}
              sizes={CONTENT_IMAGE_SIZES}
            />
          </a>
        );
      }
    },
  };

  return (
    <PhotoSwipeClient>
      {parse(sanitizeRichText(html), options)}
    </PhotoSwipeClient>
  );
}
/**
 * 富文本展示组件，负责解析并渲染经过清洗的 HTML 内容。
 */
