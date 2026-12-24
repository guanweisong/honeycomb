"use client";

import {
  getVisibleNodeCount,
  SortableTree,
} from "@nosferatu500/react-sortable-tree";
import { useState } from "react";
import { toast } from "sonner";
import type { CheckedMenuData } from "@/app/admin/(dashboard)/menu/components/menu-transforms";
import { Save } from "lucide-react";
import { renderCategoryTitleByDepth } from "@/app/admin/(dashboard)/post/edit/components/category-title";
import {
  useCan,
  useCurrentUser,
} from "@/app/admin/(dashboard)/providers/use-current-user";
import { Permission } from "@/lib/auth/permissions";
import { MenuType } from "@/features/menu/types/menu.type";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/LoadingButton";
import { RetryAlert } from "@/components/Alert";
import { Checkbox } from "@/components/Checkbox";
import { Tabs } from "@/components/Tabs";
import LoadingState from "@/components/LoadingState";
import { useMenuActions } from "@/app/admin/(dashboard)/menu/menu-actions";
import { useMenuQuery } from "@/app/admin/(dashboard)/menu/components/menu-query";
import { useMenuTreeEditor } from "@/app/admin/(dashboard)/menu/components/use-menu-tree-editor";

const MENU_TREE_ROW_HEIGHT = 50;

export function MenuPageShell() {
  const { user } = useCurrentUser();
  return <MenuEditor key={user?.id ?? "signed-out"} />;
}

function MenuEditor() {
  const canUpdateMenu = useCan(Permission.menuUpdate);
  const {
    pageList,
    categoryList,
    checkedData,
    pageLoading,
    categoryLoading,
    categoryError,
    categoryFetching,
    retryCategory,
    pageError,
    pageFetching,
    retryPages,
    menuLoading,
    menuError,
    menuFetching,
    refetchMenu,
  } = useMenuQuery();
  const actions = useMenuActions(refetchMenu);
  const { loading, blocked, clearBlocked } = actions;
  const editor = useMenuTreeEditor(checkedData, loading || blocked);
  const hasBaseline = editor.baseVersion !== undefined;
  const submit = () =>
    actions.submit(editor.checkedList, editor.baseVersion, editor.acknowledge);
  const [latest, setLatest] = useState<CheckedMenuData>();
  const reviewLatest = async () => {
    try {
      const response = await refetchMenu();
      if (!response.isSuccess || !response.data) throw new Error("refresh");
      setLatest(response.data);
    } catch {
      toast.error("最新菜单读取失败，本地输入已保留");
    }
  };
  const menuTreeHeight =
    Math.max(getVisibleNodeCount({ treeData: editor.menuTree }), 1) *
    MENU_TREE_ROW_HEIGHT;

  return (
    <div className="flex gap-6">
      <div className="w-72">
        <div className="text-lg">可选菜单项</div>
        <div className="text-gray-500">勾选菜单项添加到右侧</div>
        <Tabs
          className="mt-3"
          tabs={[
            {
              label: "分类",
              value: "1",
              content: (
                <div className="overflow-y-auto bg-gray-50 py-2">
                  {categoryError && (
                    <RetryAlert
                      description="分类加载失败。"
                      retrying={categoryFetching}
                      onRetry={() => retryCategory()}
                      retryLabel="重试加载分类"
                    />
                  )}
                  {categoryLoading && !categoryList?.list?.length ? (
                    <LoadingState variant="region" />
                  ) : (
                    categoryList?.list?.map((item) => (
                      <div
                        key={item.id}
                        className="px-3 leading-8 transition-all hover:bg-gray-100"
                      >
                        <Checkbox
                          onCheckedChange={(checked) =>
                            editor.onCheck(
                              item,
                              checked === true,
                              MenuType.CATEGORY,
                            )
                          }
                          checked={editor.getCheckedStatus(item)}
                          disabled={editor.getDisabledStatus(item)}
                          label={renderCategoryTitleByDepth(
                            item.title?.zh,
                            item,
                          )}
                        />
                      </div>
                    ))
                  )}
                </div>
              ),
            },
            {
              label: "页面",
              value: "2",
              content: (
                <div className="overflow-y-auto bg-gray-50 py-2">
                  {pageError && (
                    <RetryAlert
                      description={
                        pageList?.list?.length
                          ? "部分页面未加载。"
                          : "页面加载失败。"
                      }
                      retrying={pageFetching}
                      onRetry={() => retryPages()}
                      retryLabel="重试加载页面"
                    />
                  )}
                  {pageLoading && !pageList?.list?.length ? (
                    <LoadingState variant="region" />
                  ) : (
                    pageList?.list?.map((item) => (
                      <div
                        key={item.id}
                        className="px-3 leading-8 transition-all hover:bg-gray-100"
                      >
                        <Checkbox
                          onCheckedChange={(checked) =>
                            editor.onCheck(
                              item,
                              checked === true,
                              MenuType.PAGE,
                            )
                          }
                          checked={editor.getCheckedStatus(item)}
                          disabled={editor.getDisabledStatus(item)}
                          label={item.title?.zh}
                        />
                      </div>
                    ))
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
      <div className="flex-1">
        <div className="text-lg">菜单结构</div>
        <div className="text-gray-500">
          {editor.checkedList.length > 0
            ? "拖拽下方菜单进行排序"
            : "请先从左侧选择菜单"}
        </div>
        {canUpdateMenu && (
          <LoadingButton
            onClick={submit}
            loading={loading}
            loadingLabel="保存"
            disabled={
              loading ||
              blocked ||
              editor.baseVersion === undefined ||
              !editor.dirty
            }
            className="mb-1 mt-2"
          >
            <Save aria-hidden="true" data-icon="inline-start" /> 保存
          </LoadingButton>
        )}
        {!hasBaseline && menuError && (
          <RetryAlert
            description="菜单读取失败，请重试后再编辑。"
            retrying={menuFetching}
            onRetry={() => refetchMenu()}
            retryLabel="重试加载菜单"
          />
        )}
        {blocked && (
          <RetryAlert
            description="保存发生冲突或结果未知，请先核对服务器。"
            onRetry={reviewLatest}
            retryLabel="读取最新菜单供核对"
          />
        )}
        {latest && (
          <div>
            <p>
              服务器版本 {latest.version}
              。确认后保留本地菜单，以此版本继续保存；或放弃本地更改。
            </p>
            <pre className="max-h-48 overflow-auto">
              {JSON.stringify(latest.list, null, 2)}
            </pre>
            <Button
              onClick={() => {
                editor.acceptLatest(latest, true);
                clearBlocked();
                setLatest(undefined);
              }}
            >
              已核对，保留本地并使用此版本
            </Button>
            <Button
              onClick={() => {
                editor.acceptLatest(latest, false);
                clearBlocked();
                setLatest(undefined);
              }}
            >
              放弃本地，加载服务器菜单
            </Button>
          </div>
        )}
        <div className="bg-gray-50 my-2 py-2">
          {menuLoading ? (
            <LoadingState variant="region" />
          ) : (
            <SortableTree
              aria-label="菜单结构"
              className="menu-tree"
              treeData={editor.menuTree}
              canDrag={hasBaseline}
              onChange={editor.onDragEnd}
              generateNodeProps={({ node }) => ({
                buttons:
                  canUpdateMenu && typeof node.id === "string"
                    ? [
                        <Button
                          key="remove"
                          size="sm"
                          variant="outline"
                          disabled={!hasBaseline}
                          aria-label={`移除此菜单及子项：${node.title}`}
                          onClick={() => {
                            if (typeof node.id === "string")
                              editor.removeBranch(node.id);
                          }}
                        >
                          移除
                        </Button>,
                      ]
                    : [],
              })}
              rowHeight={MENU_TREE_ROW_HEIGHT}
              style={{ height: menuTreeHeight }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
/**
 * 菜单管理页组件，负责菜单树编辑、选择和保存操作。
 */
