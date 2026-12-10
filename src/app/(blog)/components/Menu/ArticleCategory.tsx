"use client";

import { useEffect } from "react";
import { trpc } from "@/lib/trpc/client/trpc";

export function ArticleCategory({
  postId,
  categoryId,
}: {
  postId: string;
  categoryId: string;
}) {
  const utils = trpc.useUtils();

  useEffect(() => {
    utils.post.getCategoryId.setData({ id: postId }, { categoryId });
  }, [utils, postId, categoryId]);

  return null;
}
