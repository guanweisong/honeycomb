import MultiLangText from "@/components/MultiLangText";
import { ColumnDef } from "@tanstack/react-table";
import type { TagRecord as TagEntity } from "@/features/tag/types/tag.record";
import { adminDateColumn } from "@/app/admin/(dashboard)/lib/admin-date-column";

/**
 * 标签列表的表格列定义。
 * 定义了标签管理页面中 `DataTable` 组件的每一列的显示方式和数据源。
 */
export const tagTableColumns: ColumnDef<TagEntity>[] = [
  {
    accessorKey: "name",
    header: "标签名称",
    cell: ({ row }) => {
      /**
       * 渲染标签名称的单元格。
       * 显示多语言标签名称。
       */
      return <MultiLangText text={row.original.name} />;
    },
  },
  adminDateColumn<TagEntity>("createdAt", "添加时间"),
  adminDateColumn<TagEntity>("updatedAt", "最后更新日期"),
];
