import {
  isDeterminateRejectionCode,
  readTrpcErrorCode,
} from "@/lib/trpc/client/mutation-error";
import { ModalType } from "@/app/admin/(dashboard)/types/modal-type";

export type AdminDialogState<Record> = {
  type?: ModalType;
  open: boolean;
  record?: Record;
};

export function createInitialAdminDialogState<
  Record,
>(): AdminDialogState<Record> {
  return { type: ModalType.ADD, open: false };
}

export function openAddAdminDialog<Record>(): AdminDialogState<Record> {
  return { type: ModalType.ADD, open: true, record: undefined };
}

export function openEditAdminDialog<Record>(
  record: Record,
): AdminDialogState<Record> {
  return { type: ModalType.EDIT, open: true, record };
}

export function closeAdminDialog<Record>(): AdminDialogState<Record> {
  return { open: false };
}

export type AdminMutationState = "success" | "error" | "noop";
export type AdminTargetMutationState = AdminMutationState | "missing-target";

export type AdminMutationFeedback = {
  refetch: () => unknown;
  notifySuccess: (message: string) => void;
  notifyWarning?: (message: string) => void;
  notifyError: (message: string) => void;
};

export type AdminListActionOptions<Record> = {
  selectedRows: Record[];
  onSelectionChange: (rows: Record[]) => void;
  refetch: () => unknown;
};

/** Mark all cached filter variants stale, then refresh only the current list. */
export function createAdminListRefresh(
  procedure: {
    invalidate: (
      input: undefined,
      filters: { refetchType: "none" },
    ) => Promise<unknown>;
  },
  refetch: () => unknown,
) {
  return async () => {
    await procedure
      .invalidate(undefined, { refetchType: "none" })
      .catch(() => {});
    return refetch();
  };
}

interface RunAdminMutationOptions<Input, Result> extends AdminMutationFeedback {
  input: Input;
  mutate: (input: Input) => Promise<Result>;
  isSuccess?: (result: Result) => boolean;
  successMessage: string;
  errorMessage: string;
  refreshWarningMessage?: string;
}

/** Ensures an update targets the selected record, never a submitted id. */
export function withAdminRecordId<
  Record extends { id: string },
  Values extends object,
>(record: Record, values: Values): Values & { id: string } {
  return { ...values, id: record.id };
}

export function notifyPublicSyncWarning(
  result: unknown,
  notifyWarning: (message: string) => void,
): boolean {
  if (
    typeof result !== "object" ||
    result === null ||
    !("publicSync" in result) ||
    result.publicSync !== "degraded"
  )
    return false;

  notifyWarning("已保存，公开内容同步未完成，请稍后检查公开页面");
  return true;
}

export function adminMutationErrorMessage(
  error: unknown,
  rejectionMessage: string,
) {
  const code = readTrpcErrorCode(error);
  if (isDeterminateRejectionCode(code)) return rejectionMessage;
  if (code === "CONFLICT") return "操作未完成，请核对当前数据后再试";
  return "操作结果暂时无法确认，请先核对列表，不要直接重复提交";
}

export async function runAdminMutation<Input, Result>({
  input,
  mutate,
  isSuccess,
  refetch,
  notifySuccess,
  notifyWarning,
  notifyError,
  successMessage,
  errorMessage,
  refreshWarningMessage = "操作已完成，列表待刷新，请勿重复提交",
}: RunAdminMutationOptions<Input, Result>): Promise<AdminMutationState> {
  let result: Result;
  try {
    result = await mutate(input);
  } catch (error) {
    notifyError(adminMutationErrorMessage(error, errorMessage));
    return "error";
  }
  if (isSuccess && !isSuccess(result)) return "noop";
  if (!notifyWarning || !notifyPublicSyncWarning(result, notifyWarning)) {
    notifySuccess(successMessage);
  }
  let refreshFailed = false;
  try {
    const refresh = await refetch();
    // TanStack Query may resolve with isSuccess:false rather than reject.
    refreshFailed =
      typeof refresh === "object" &&
      refresh !== null &&
      "isSuccess" in refresh &&
      refresh.isSuccess === false;
  } catch {
    refreshFailed = true;
  }
  // The write has committed. Local refresh and public-cache sync are independent:
  // warn about each failed operation, but never invite a repeat write.
  if (refreshFailed) notifyWarning?.(refreshWarningMessage);
  return "success";
}

export type AdminRecordUpdateOptions<
  Record extends { id: string },
  Values extends { id: string },
> = AdminMutationFeedback & {
  record?: Record;
  values: Values;
  update: (input: Values) => Promise<unknown>;
};

export async function submitAdminRecordUpdate<
  Record extends { id: string },
  Values extends { id: string },
>(
  {
    record,
    values,
    update,
    ...feedback
  }: AdminRecordUpdateOptions<Record, Values>,
  missingTargetMessage: string,
  toPatch?: (record: Record, values: Values) => Values,
): Promise<AdminTargetMutationState> {
  if (!record?.id) {
    feedback.notifyError(missingTargetMessage);
    return "missing-target";
  }
  return runAdminMutation({
    ...feedback,
    input: withAdminRecordId(
      record,
      toPatch ? toPatch(record, values) : values,
    ),
    mutate: update,
    successMessage: "更新成功",
    errorMessage: "更新失败",
  });
}

interface SubmitAdminBatchDeleteOptions<Selection> {
  selectedRows: readonly { id: string }[];
  deleteItems: (ids: string[]) => Promise<AdminMutationState>;
  onSelectionChange: (rows: Selection[]) => void;
}

export async function submitAdminBatchDelete<Selection>({
  selectedRows,
  deleteItems,
  onSelectionChange,
}: SubmitAdminBatchDeleteOptions<Selection>): Promise<boolean> {
  const state = await deleteItems(selectedRows.map((row) => row.id));
  if (state !== "success") return false;
  onSelectionChange([]);
  return true;
}
