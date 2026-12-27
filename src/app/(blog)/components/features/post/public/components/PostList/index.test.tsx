import React, { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "@/app/(blog)/messages/en.json";
import zhMessages from "@/app/(blog)/messages/zh.json";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const fetches: string[] = [];
let prerendering = false;
let queryHookCalls = 0;
const fetchOptions: Array<{ cancelRefetch: boolean } | undefined> = [];
const observers: Array<{
  callback: (entries: Array<{ isIntersecting: boolean }>) => void;
  observe: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  options?: IntersectionObserverInit;
}> = [];

function intersect(isIntersecting = true) {
  observers.at(-1)?.callback([{ isIntersecting }]);
}
let listState: {
  data?: { pages: Array<{ list?: unknown[] }> };
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetching: boolean;
  isError: boolean;
  isFetchNextPageError: boolean;
};

vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  return {
    ...original,
    ViewTransition: ({ children }: { children: React.ReactNode }) => children,
  };
});

vi.mock("next/image", () => ({
  default: ({
    preload,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { preload?: boolean }) =>
    React.createElement("img", {
      ...props,
      "data-preload": preload ? "true" : "false",
    }),
}));

vi.mock("@/app/(blog)/components/features/post/public/use-post-list", () => ({
  default: (_params: unknown, _initialData: unknown, enabled?: boolean) => {
    if (enabled !== false) queryHookCalls += 1;
    if (prerendering && enabled !== false) {
      throw new Error("The client query must be disabled during prerender");
    }
    return {
      ...listState,
      fetchNextPage: (options?: { cancelRefetch: boolean }) => {
        fetches.push("next");
        fetchOptions.push(options);
        return Promise.resolve();
      },
      refetch: () => fetches.push("refetch"),
    };
  },
}));

vi.mock("next-intl/navigation", () => ({
  createNavigation: () => ({
    Link: ({
      children,
      prefetch,
      ...props
    }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
      prefetch?: import("next/link").LinkProps["prefetch"];
    }) => (
      <a {...props} data-prefetch={String(prefetch)}>
        {children}
      </a>
    ),
  }),
}));

import PostList from "@/app/(blog)/components/features/post/public/components/PostList/index";
import type { PublicPostListItem as PostListViewModel } from "@/features/post/types/post.read-model";
import { PostType } from "@/features/post/types/post.type";

const makePost = (
  overrides: Partial<PostListViewModel> &
    Pick<PostListViewModel, "id" | "type">,
): PostListViewModel => ({
  excerpt: null,
  movieTime: null,
  quoteAuthor: null,
  quoteContent: null,
  title: null,
  updatedAt: null,
  ...overrides,
});

const makeCover = (url: string) => ({ url, height: 600, width: 800 });

const posts = [
  makePost({
    cover: makeCover("/article.jpg"),
    excerpt: { zh: "文章摘要" },
    id: "article",
    title: { zh: "文章标题" },
    type: PostType.ARTICLE,
  }),
  makePost({
    cover: makeCover("/movie.jpg"),
    id: "movie",
    movieTime: "2020-05-06T00:00:00.000Z",
    title: { zh: "电影标题" },
    type: PostType.MOVIE,
  }),
  makePost({
    cover: makeCover("/photo.jpg"),
    id: "photo",
    title: { zh: "照片标题" },
    type: PostType.PHOTOGRAPH,
  }),
  makePost({
    id: "quote",
    quoteAuthor: { zh: "引用作者" },
    quoteContent: { zh: "引用正文" },
    type: PostType.QUOTE,
  }),
];

describe("PostList", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    fetches.length = 0;
    queryHookCalls = 0;
    fetchOptions.length = 0;
    observers.length = 0;
    vi.stubGlobal(
      "IntersectionObserver",
      function (
        callback: (entries: Array<{ isIntersecting: boolean }>) => void,
        options?: IntersectionObserverInit,
      ) {
        const observer = {
          callback,
          options,
          observe: vi.fn(),
          disconnect: vi.fn(),
        };
        observers.push(observer);
        return observer;
      },
    );
    listState = {
      data: { pages: [{ list: posts }] },
      hasNextPage: false,
      isFetchingNextPage: false,
      isFetching: false,
      isError: false,
      isFetchNextPageError: false,
    };
    Object.defineProperty(document.body, "scrollHeight", {
      configurable: true,
      value: 10000,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 800,
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  async function renderList(locale: "zh" | "en" = "zh") {
    await act(async () => {
      root.render(
        <NextIntlClientProvider
          locale={locale}
          messages={locale === "en" ? enMessages : zhMessages}
          timeZone="UTC"
        >
          <PostList queryParams={{ limit: 10 }} />
        </NextIntlClientProvider>,
      );
    });
  }

  it("retains URL-specific prefetch for article entry links through the blog Link", async () => {
    await renderList();

    const links = container.querySelectorAll('a[href="/archives/article"]');
    expect(links).toHaveLength(3);
    for (const link of links)
      expect(link.getAttribute("data-prefetch")).toBe("true");
  });

  it("renders initial cards while the client query is disabled during prerender", () => {
    prerendering = true;
    try {
      const html = renderToStaticMarkup(
        <NextIntlClientProvider
          locale="zh"
          messages={zhMessages}
          timeZone="UTC"
        >
          <PostList
            queryParams={{ limit: 10 }}
            initialData={{ list: posts, total: posts.length, nextCursor: null }}
          />
        </NextIntlClientProvider>,
      );

      expect(html).toContain("文章标题");
      expect(queryHookCalls).toBe(0);
    } finally {
      prerendering = false;
    }
  });

  it("keeps the server-rendered cover node when the client enables pagination", async () => {
    const initialData = { list: posts, total: posts.length, nextCursor: null };
    const view = (
      <NextIntlClientProvider locale="zh" messages={zhMessages} timeZone="UTC">
        <PostList queryParams={{ limit: 10 }} initialData={initialData} />
      </NextIntlClientProvider>
    );

    await act(async () => root.unmount());
    container.innerHTML = renderToString(view);
    const cover = container.querySelector('img[alt="文章标题"]');
    expect(cover).not.toBeNull();
    await act(async () => {
      root = hydrateRoot(container, view);
    });

    expect(container.querySelector('img[alt="文章标题"]')).toBe(cover);
  });

  it.each([
    ["en", ["Article", "Movie", "Gallery"]],
    ["zh", ["文章", "电影", "画廊"]],
  ] as const)("localizes cover badges for %s", async (locale, labels) => {
    await renderList(locale);
    const badges = Array.from(
      container.querySelectorAll("a.relative span"),
    ).map((element) => element.textContent);
    expect(badges).toEqual(labels);
    expect(container.querySelectorAll("a.relative")).toHaveLength(3);
  });

  it.each([
    ["1895-12-28", " (1895)"],
    ["2020-05-06T00:00:00.000Z", " (2020)"],
    ["2026-01-01T01:02:03+08:00", " (2025)"],
    ["2200-01-01", " (2200)"],
    [null, ""],
    [undefined, ""],
    ["not-a-date", ""],
    ["   ", ""],
  ])("omits empty movie year decorations for %s", async (movieTime, suffix) => {
    listState.data = { pages: [{ list: [{ ...posts[1], movieTime }] }] };
    await renderList();
    expect(container.querySelector("a.block.text-lg")?.textContent).toBe(
      `电影标题${suffix}`,
    );
  });

  it("renders article, movie, photograph and quote cards", async () => {
    await renderList();

    expect(container.textContent).toContain("文章标题");
    expect(container.textContent).toContain("文章摘要");
    expect(container.textContent).toContain("电影标题 (2020)");
    expect(container.textContent).toContain("照片标题");
    expect(container.textContent).toContain("“引用正文” —— 引用作者");
    expect(container.querySelectorAll("img")).toHaveLength(3);
    for (const image of container.querySelectorAll("img")) {
      expect(image.getAttribute("sizes")).toBe(
        "(max-width: 719px) calc(100vw - 16px), (max-width: 831px) 702px, (max-width: 935px) calc(100vw - 18px), 918px",
      );
    }
    expect(container.querySelector("img")?.getAttribute("data-preload")).toBe(
      "true",
    );
    expect(
      container.querySelectorAll('a[href="/archives/article"]'),
    ).toHaveLength(3);
    expect(container.textContent).toContain(zhMessages.PostList.listEnd);
  });

  it("preloads only the first valid cover after coverless and incomplete cards", async () => {
    listState.data = {
      pages: [
        {
          list: [
            { ...posts[3], cover: makeCover("/quote.jpg") },
            {
              ...posts[0],
              id: "incomplete",
              cover: { ...makeCover("/invalid.jpg"), width: null },
            },
            posts[1],
            posts[2],
          ],
        },
      ],
    };

    await renderList();

    expect(
      Array.from(container.querySelectorAll('img[data-preload="true"]')).map(
        (image) => image.getAttribute("src"),
      ),
    ).toEqual(["/movie.jpg"]);
    expect(
      container
        .querySelector('img[src="/photo.jpg"]')
        ?.getAttribute("data-preload"),
    ).toBe("false");
  });

  it("does not promote a cover from an appended page", async () => {
    listState.data = { pages: [{ list: [posts[3]] }, { list: [posts[0]] }] };

    await renderList();

    expect(
      container
        .querySelector('img[src="/article.jpg"]')
        ?.getAttribute("data-preload"),
    ).toBe("false");
  });

  it("omits unsafe media promotion and date formatting for incomplete data", async () => {
    listState.data = {
      pages: [
        {
          list: [
            {
              cover: { height: 600, url: "/incomplete.jpg", width: null },
              id: "incomplete",
              movieTime: null,
              title: { zh: "未完整电影" },
              type: "MOVIE",
            },
          ],
        },
      ],
    };

    await renderList();

    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("未完整电影");
    expect(container.textContent).not.toContain("Invalid Date");
  });

  it("observes a 300px sentinel and loads only when it intersects", async () => {
    listState.hasNextPage = true;
    await renderList();

    expect(fetches).toEqual([]);
    expect(observers.at(-1)?.options).toEqual({ rootMargin: "300px" });
    expect(observers.at(-1)?.observe).toHaveBeenCalledWith(
      container.querySelector('[data-testid="post-list-sentinel"]'),
    );
    await act(async () => intersect());
    expect(fetches).toEqual(["next"]);
    expect(fetchOptions).toEqual([{ cancelRefetch: false }]);
    expect(container.textContent).not.toContain(zhMessages.PostList.listEnd);
  });

  it.each([
    ["the next request is already pending", true, true, true],
    ["the sentinel is outside the viewport", false, true, false],
    ["there is no next page", true, false, false],
  ])(
    "does not load when %s",
    async (_label, visible, hasNextPage, isFetchingNextPage) => {
      listState.hasNextPage = hasNextPage;
      listState.isFetchingNextPage = isFetchingNextPage;
      listState.isFetching = isFetchingNextPage;

      await renderList();
      await act(async () => intersect(visible));

      expect(fetches).toEqual([]);
    },
  );

  it("does not overlap an in-flight background refresh", async () => {
    listState.hasNextPage = true;
    listState.isFetching = true;
    await renderList();
    await act(async () => intersect());
    expect(fetches).toEqual([]);
  });

  it("keeps loaded posts and stops automatic requests after a next-page error", async () => {
    listState.hasNextPage = true;
    listState.isFetchingNextPage = true;
    listState.isFetching = true;
    await renderList();

    listState.isFetchingNextPage = false;
    listState.isFetching = false;
    listState.isError = true;
    listState.isFetchNextPageError = true;
    await renderList();
    await act(async () => intersect());

    expect(fetches).toEqual([]);
    expect(container.textContent).toContain("文章标题");
    expect(container.textContent).toContain("照片标题");
    expect(container.querySelector('[role="alert"]')?.textContent).toBeTruthy();
    expect(container.textContent).not.toContain(zhMessages.PostList.listEnd);
  });

  it("retries a failed next page only when its accessible button is clicked", async () => {
    listState.hasNextPage = true;
    listState.isError = true;
    listState.isFetchNextPageError = true;
    await renderList();

    const retry = container.querySelector("button");
    expect(retry?.textContent).toBe(zhMessages.Error.tryAgain);
    expect(retry?.type).toBe("button");
    expect(retry?.disabled).toBe(false);
    await act(async () => retry?.click());

    expect(fetches).toEqual(["next"]);
    expect(fetchOptions).toEqual([{ cancelRefetch: false }]);
    listState.isFetchingNextPage = true;
    listState.isFetching = true;
    await renderList();
    expect(container.querySelector("button")?.disabled).toBe(true);
    await act(async () => container.querySelector("button")?.click());
    expect(fetches).toEqual(["next"]);
    expect(fetchOptions).toEqual([{ cancelRefetch: false }]);
  });

  it("retries an initial error instead of claiming the feed has ended", async () => {
    listState.data = undefined;
    listState.isError = true;
    await renderList();

    expect(container.textContent).not.toContain(zhMessages.PostList.listEnd);
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    await act(async () => container.querySelector("button")?.click());

    expect(fetches).toEqual(["refetch"]);
  });

  it("does not report the end while an initial request is being retried", async () => {
    listState.data = undefined;
    listState.isFetching = true;
    await renderList();

    expect(container.textContent).not.toContain(zhMessages.PostList.listEnd);
    expect(fetches).toEqual([]);
  });

  it("resumes automatic loading when the query recovers", async () => {
    listState.hasNextPage = true;
    listState.isError = true;
    listState.isFetchNextPageError = true;
    await renderList();
    expect(fetches).toEqual([]);

    listState.isError = false;
    listState.isFetchNextPageError = false;
    await renderList();
    await act(async () => intersect());

    expect(fetches).toEqual(["next"]);
    expect(fetchOptions).toEqual([{ cancelRefetch: false }]);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector("button")).toBeNull();
  });

  it("disconnects the sentinel when unmounted", async () => {
    listState.hasNextPage = true;
    await renderList();
    const observer = observers.at(-1);
    expect(observer).toBeDefined();
    await act(async () => root.render(null));
    expect(observer?.disconnect).toHaveBeenCalledOnce();
  });

  it("shows a skeleton while fetching the next page", async () => {
    listState.hasNextPage = true;
    listState.isFetchingNextPage = true;
    listState.isFetching = true;
    await renderList();

    expect(
      container.querySelector('[role="status"][aria-busy="true"]'),
    ).not.toBeNull();
    expect(container.querySelector(".animate-spin")).toBeNull();
  });

  it("treats missing page lists as an empty completed feed", async () => {
    listState.data = { pages: [{}] };
    await renderList();

    expect(container.querySelectorAll('a[href^="/archives/"]')).toHaveLength(0);
    expect(container.textContent).toContain(zhMessages.PostList.listEnd);
  });
});
