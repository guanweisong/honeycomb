"use client";

import { useState } from "react";
import Link from "next/link";
import {
  adminDetailQueryOptions,
  adminListQueryOptions,
} from "@/app/admin/(dashboard)/config/query-options";
import { Pencil, Plus, Trash } from "lucide-react";
import { toast } from "sonner";
import { runAdminMutation } from "@/app/admin/(dashboard)/lib/action-state";
import { postListTableColumns } from "@/app/admin/(dashboard)/post/list/components/constants/post-list-table-columns";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/Dialog";
import { DynamicForm } from "@/components/DynamicForm";
import { DataTable } from "@/components/DataTable";
import { useAdminTableState } from "@/app/admin/(dashboard)/lib/use-admin-table-state";
import type { PostDelete } from "@/features/post/types/post.delete";
import { PostListQuerySchema } from "@/features/post/schemas/post.list-query.schema";
import { trpc } from "@/lib/trpc/client/trpc";
import type { AdminPostListItem } from "@/features/post/types/post.read-model";
import { Permission } from "@/lib/auth/permissions";
import { useCan } from "@/app/admin/(dashboard)/providers/use-current-user";

/**
 * 文章列表客户端壳，负责查询、筛选、权限控制和删除交互。
 */
export default function PostListClient() {
  const canCreatePost = useCan(Permission.postCreate);
  const canUpdatePost = useCan(Permission.postUpdate);
  const canDeletePost = useCan(Permission.postDelete);
  const tableState = useAdminTableState();
  const [deleteItems, setDeleteItems] = useState<PostDelete["items"] | null>(
    null,
  );
  const utils = trpc.useUtils();
  const prefetchDetail = (id: string) => {
    void utils.post.adminDetail.prefetch(
      { id },
      { ...adminDetailQueryOptions, retry: false },
    );
  };
  const { data, isFetching, isError, refetch } = trpc.post.adminIndex.useQuery(
    PostListQuerySchema.parse(tableState.requestState.requestParams),
    adminListQueryOptions,
  );
  const selectedRows = tableState.getSelectedRows(data?.list);
  const destroyPost = trpc.post.destroy.useMutation({
    // Mark every filter stale; the existing flow refreshes the current list once.
    onSuccess: () =>
      utils.post.adminIndex
        .invalidate(undefined, { refetchType: "none" })
        .catch(() => {}),
  });

  const handleDeleteItem = async (items: PostDelete["items"]) => {
    return runAdminMutation({
      input: { items },
      mutate: destroyPost.mutateAsync,
      refetch,
      notifySuccess: toast.success,
      notifyWarning: toast.warning,
      notifyError: toast.error,
      successMessage: "删除成功",
      errorMessage: "删除失败",
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteItems) return false;
    const result = await handleDeleteItem(deleteItems);
    if (result !== "success") return false;
    tableState.clearSelection();
    return true;
  };

  return (
    <>
      <DataTable<AdminPostListItem>
        getRowId={tableState.getRowId}
        requestState={tableState.requestState}
        data={{
          list: data?.list ?? [],
          total: data?.total ?? 0,
        }}
        columns={postListTableColumns}
        isFetching={isFetching}
        error={isError}
        onRetry={() => refetch()}
        selectableRows={canDeletePost}
        selectedRowIds={tableState.selectedRowIds}
        onSelectedRowIdsChange={tableState.setSelectedRowIds}
        toolBar={(table) => (
          <div className="flex justify-between">
            <div className="flex gap-1">
              {canCreatePost && (
                <Button asChild variant="outline">
                  <Link href="/admin/post/edit">
                    <Plus aria-hidden="true" data-icon="inline-start" />{" "}
                    添加新文章
                  </Link>
                </Button>
              )}
              {canDeletePost && (
                <Button
                  variant="outline"
                  disabled={!selectedRows.length}
                  onClick={() =>
                    setDeleteItems(
                      selectedRows.map(({ id, version }) => ({
                        id,
                        expectedVersion: version,
                      })),
                    )
                  }
                >
                  <Trash aria-hidden="true" data-icon="inline-start" /> 批量删除
                </Button>
              )}
            </div>
            <DynamicForm
              schema={PostListQuerySchema}
              fields={[
                {
                  name: "title",
                  label: "搜索文章",
                  labelHidden: true,
                  type: "text",
                  placeholder: "请输入文章名称进行搜索",
                },
              ]}
              onSubmit={({ title }) =>
                table.getColumn("title")?.setFilterValue(title)
              }
              inline
              submitProps={{ children: "查询", variant: "outline" }}
            />
          </div>
        )}
        rowActions={(row) => (
          <div className="flex gap-1">
            {canUpdatePost && (
              <Button
                variant="secondary"
                size="sm"
                aria-label="编辑文章"
                asChild
              >
                <Link
                  href={`/admin/post/edit?id=${row.id}`}
                  onMouseEnter={() => prefetchDetail(row.id)}
                  onFocus={() => prefetchDetail(row.id)}
                >
                  <Pencil />
                </Link>
              </Button>
            )}
            {canDeletePost && (
              <Button
                variant="secondary"
                size="sm"
                aria-label="删除文章"
                onClick={() =>
                  setDeleteItems([{ id: row.id, expectedVersion: row.version }])
                }
              >
                <Trash />
              </Button>
            )}
          </div>
        )}
      />
      <Dialog
        open={deleteItems !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteItems(null);
        }}
        type="danger"
        title="确定要删除吗？"
        onOK={handleConfirmDelete}
      />
    </>
  );
}
