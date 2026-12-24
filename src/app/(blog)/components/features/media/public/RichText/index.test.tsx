import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({
    preload,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { preload?: boolean }) => (
    // oxlint-disable-next-line nextjs/no-img-element
    <img
      alt={props.alt ?? ""}
      {...props}
      data-preload={String(preload ?? false)}
    />
  ),
}));

vi.mock("@/components/PhotoSwipe", () => ({
  PhotoSwipeClient: ({ children }: { children: React.ReactNode }) => (
    <section data-testid="photo-swipe">{children}</section>
  ),
}));

import { RichText } from ".";

type RichTextProps = React.ComponentProps<typeof RichText>;

const image = {
  key: "cover-key",
  url: "https://cdn.example.test/cover.jpg",
  name: "封面图",
  width: 1200,
  height: 800,
  id: "media-1",
  size: 1024,
  type: "image/jpeg",
  color: null,
  createdAt: null,
  updatedAt: null,
};

describe("RichText", () => {
  let container: HTMLDivElement;
  let root: Root;

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
  });

  const render = (props: RichTextProps) => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<RichText {...props} />));
  };

  it("parses text and wraps known images for PhotoSwipe", () => {
    render({
      html: `<p>正文</p><img src="${image.url}" />`,
      images: [image],
    });

    expect(
      container.querySelector('[data-testid="photo-swipe"]'),
    ).not.toBeNull();
    expect(container.querySelector("p")?.textContent).toBe("正文");
    const link = container.querySelector(
      'a[href="https://cdn.example.test/cover.jpg"]',
    );
    expect(link?.getAttribute("data-pswp-width")).toBe("1200");
    expect(link?.getAttribute("data-pswp-height")).toBe("800");
    expect(link?.getAttribute("rel")?.split(" ")).toEqual(
      expect.arrayContaining(["noopener", "noreferrer"]),
    );
    expect(link?.querySelector("img")?.alt).toBe("封面图");
    expect(link?.querySelector("img")?.getAttribute("sizes")).toBe(
      "(max-width: 719px) calc(100vw - 16px), (max-width: 831px) 702px, (max-width: 935px) calc(100vw - 18px), 918px",
    );
  });

  it("keeps authored alternative text instead of substituting the media name", () => {
    render({
      html: `<img src="${image.url}" alt="窗边的夕阳" />`,
      images: [image],
    });

    const link = container.querySelector("a[data-pswp-width]");
    expect(link?.querySelector("img")?.alt).toBe("窗边的夕阳");
    expect(link?.hasAttribute("aria-label")).toBe(false);
  });

  it("keeps explicitly decorative images empty without leaving the zoom link unnamed", () => {
    render({
      html: `<img src="${image.url}" alt="" />`,
      images: [image],
    });

    const link = container.querySelector("a[data-pswp-width]");
    expect(link?.querySelector("img")?.alt).toBe("");
    expect(link?.getAttribute("aria-label")).toBe("封面图");
  });

  it("preloads only a valid image that opens the article", () => {
    render({
      html:
        '  <p><img src="' +
        image.url +
        '" /></p><p><img src="' +
        image.url +
        '" /></p>',
      images: [image],
      prioritizeOpeningImage: true,
    });

    expect(
      Array.from(container.querySelectorAll("img")).map((image) =>
        image.getAttribute("data-preload"),
      ),
    ).toEqual(["true", "false"]);
  });

  it.each([
    ["a leading text block", "<p>导读</p>"],
    [
      "an earlier image with no media record",
      '<img src="https://cdn.example.test/not-in-library.jpg" />',
    ],
  ])("does not preload an image below %s", (_name, prefix) => {
    render({
      html: prefix + '<p><img src="' + image.url + '" /></p>',
      images: [image],
      prioritizeOpeningImage: true,
    });

    expect(container.querySelector('img[data-preload="true"]')).toBeNull();
  });

  it("does not preload by default in other rich text contexts", () => {
    render({ html: '<p><img src="' + image.url + '" /></p>', images: [image] });
    expect(container.querySelector("img")?.getAttribute("data-preload")).toBe(
      "false",
    );
  });

  it("does not promote images absent from the media list to a gallery item", () => {
    render({
      html: '<p>正文</p><img src="https://cdn.example.test/missing.jpg" />',
    });

    expect(container.querySelector("p")?.textContent).toBe("正文");
    expect(container.querySelector("a[data-pswp-width]")).toBeNull();
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://cdn.example.test/missing.jpg",
    );
  });

  it("keeps a known image unchanged when its dimensions are incomplete", () => {
    render({
      html: `<img src="${image.url}" />`,
      images: [{ ...image, width: null }],
    });

    expect(container.querySelector(`a[href="${image.url}"]`)).toBeNull();
    expect(container.querySelector("img")?.getAttribute("src")).toBe(image.url);
  });

  it("indexes media once and preserves the first duplicate URL", () => {
    let reads = 0;
    const images = Array.from({ length: 80 }, (_, index) => ({
      ...image,
      id: `media-${index}`,
      key: `image-${index}`,
      get url() {
        reads++;
        return `https://cdn.example.test/${index}.jpg`;
      },
    }));
    render({
      html: Array.from(
        { length: 80 },
        (_, index) => `<img src="https://cdn.example.test/${index}.jpg" />`,
      ).join(""),
      images: [
        ...images,
        { ...image, url: "https://cdn.example.test/0.jpg", name: "duplicate" },
      ],
    });
    expect(container.querySelectorAll("a[data-pswp-width]")).toHaveLength(80);
    expect(container.querySelector("img")?.alt).toBe("封面图");
    expect(reads).toBeLessThanOrEqual(80 * 4);
  });

  it("renders nothing when html is empty", () => {
    render({ html: "" });

    expect(container.firstElementChild).toBeNull();
  });

  it("removes executable markup before parsing stored rich text", () => {
    render({
      html: '<p onclick="alert(1)">正文<a href="javascript:alert(2)">链接</a></p>',
    });

    expect(container.textContent).toBe("正文链接");
    expect(container.querySelector("p")?.hasAttribute("onclick")).toBe(false);
    expect(container.querySelector("a")?.hasAttribute("href")).toBe(false);
  });
});
