import { z } from "zod";
import { VersionSchema } from "@/lib/validation/version.schema";
import { MenuWriteSchema } from "@/features/menu/schemas/menu.write.schema";

export const MenuSaveSnapshotSchema = z.strictObject({
  expectedVersion: VersionSchema,
  items: MenuWriteSchema,
});
