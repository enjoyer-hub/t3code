import type { SidebarFolders } from "@t3tools/client-runtime/state/sidebar-folders";
import type { ContextMenuItem } from "@t3tools/contracts";
import { msg } from "gt-react";

import type { MessageResolver } from "../../i18n/messages";

/** `folders` is the submenu itself. `folder:<id>` files in that folder. */
export type SidebarFolderMenuId = "folders" | `folder:${string}` | "folder-new" | "folder-none";

export function isSidebarFolderMenuId(id: string | null): id is SidebarFolderMenuId {
  return id !== null && (id === "folder-new" || id === "folder-none" || id.startsWith("folder:"));
}

export function buildSidebarFolderMenuItem(
  state: {
    readonly folders: SidebarFolders;
    /** The folder of each project or thread the menu acts on; null for one in no folder. */
    readonly currentIds: ReadonlyArray<string | null>;
    readonly canCreate?: boolean;
  },
  resolve: MessageResolver,
): ContextMenuItem<SidebarFolderMenuId> {
  const { folders, currentIds, canCreate = true } = state;
  return {
    id: "folders",
    label: resolve(msg("Move to folder")),
    icon: "folder",
    children: [
      ...folders.map((folder) => ({
        id: `folder:${folder.id}` as const,
        label: folder.name,
        ...(currentIds.every((id) => id === folder.id) ? { checked: true } : {}),
      })),
      ...(canCreate
        ? [
            {
              id: "folder-new" as const,
              label: resolve(msg("New folder…")),
              icon: "folder-plus" as const,
              separatorBefore: folders.length > 0,
            },
          ]
        : []),
      ...(currentIds.some((id) => id !== null)
        ? [{ id: "folder-none" as const, label: resolve(msg("Remove from folder")) }]
        : []),
    ],
  };
}
