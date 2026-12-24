"use client";

import { focusDialogOpener } from "@/lib/hooks/use-dialog-return-focus";
import { Pencil, Plus } from "lucide-react";
import { useCan } from "@/app/admin/(dashboard)/providers/use-current-user";
import { Permission } from "@/lib/auth/permissions";
import { UserListQuerySchema } from "@/features/user/schemas/user.list.schema";
import type { UserRecord as UserEntity } from "@/features/user/types/user.record";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/DataTable";
import { useAdminTableState } from "@/app/admin/(dashboard)/lib/use-admin-table-state";
import { DeleteConfirmation } from "@/components/Dialog/DeleteConfirmation";
import { DynamicForm } from "@/components/DynamicForm";
import { UserFormDialog } from "@/app/admin/(dashboard)/user/components/UserFormDialog";
import { useUserActions } from "@/app/admin/(dashboard)/user/user-actions";
import { userTableColumns } from "@/app/admin/(dashboard)/user/components/columns/user-columns";
import { trpc } from "@/lib/trpc/client/trpc";
import { adminListQueryOptions } from "@/app/admin/(dashboard)/config/query-options";
import {
  canDeleteUserResource,
  isUserResourceProtected,
} from "@/app/admin/(dashboard)/user/components/transforms/user-transforms";

export function UserPageShell() {
  const canManageUsers = useCan(Permission.userManage);
  const tableState = useAdminTableState();
  const query = trpc.user.index.useQuery(
    UserListQuerySchema.parse(tableState.requestState.requestParams),
    adminListQueryOptions,
  );
  const selectedRows = tableState.getSelectedRows(
    query.data?.list,
    isUserResourceProtected,
  );
  const actions = useUserActions({
    selectedRows,
    onSelectionChange: tableState.clearSelection,
    refetch: query.refetch,
  });
  const {
    dialogState,
    handleAddNew,
    handleEditItem,
    handleDeleteItem,
    handleDeleteBatch,
    handleCreate,
    handleUpdate,
    handleDialogOpenChange,
  } = actions;

  return (
    <>
      <DataTable<UserEntity>
        getRowId={tableState.getRowId}
        requestState={tableState.requestState}
        data={{
          list: query.data?.list ?? [],
          total: query.data?.total ?? 0,
        }}
        columns={userTableColumns}
        isFetching={query.isFetching}
        error={query.isError}
        onRetry={() => query.refetch()}
        selectableRows={canManageUsers}
        disabledRowSelectable={isUserResourceProtected}
        selectedRowIds={tableState.selectedRowIds}
        onSelectedRowIdsChange={tableState.setSelectedRowIds}
        toolBar={(table) => (
          <div className="flex justify-between">
            {canManageUsers && (
              <div className="flex gap-1">
                <Button
                  onClickCapture={focusDialogOpener}
                  onClick={handleAddNew}
                  variant="outline"
                >
                  <Plus aria-hidden="true" data-icon="inline-start" />
                  添加新用户
                </Button>
                <DeleteConfirmation
                  batch
                  count={selectedRows.length}
                  disabled={selectedRows.length === 0}
                  onOK={handleDeleteBatch}
                />
              </div>
            )}
            <div className="flex gap-1">
              <DynamicForm
                schema={UserListQuerySchema}
                fields={[
                  {
                    name: "name",
                    type: "text",
                    label: "搜索用户",
                    labelHidden: true,
                    placeholder: "请输入用户名进行搜索",
                  },
                ]}
                onSubmit={({ name }) =>
                  table.getColumn("name")?.setFilterValue(name)
                }
                inline={true}
                submitProps={{ children: "查询", variant: "outline" }}
              />
            </div>
          </div>
        )}
        rowActions={
          canManageUsers
            ? (row) => (
                <div className="flex gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label="编辑用户"
                    onClickCapture={focusDialogOpener}
                    onClick={() => handleEditItem(row)}
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                  {canDeleteUserResource(row) && (
                    <DeleteConfirmation
                      ariaLabel="删除用户"
                      onOK={async () => {
                        return (await handleDeleteItem([row.id])) === "success";
                      }}
                    />
                  )}
                </div>
              )
            : undefined
        }
      />
      <UserFormDialog
        state={dialogState}
        onOpenChange={handleDialogOpenChange}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
      />
    </>
  );
}
/**
 * 用户管理页组件，负责查询用户、组合表格和执行用户操作。
 */
