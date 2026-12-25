import {
  addSidebarFolder,
  fileInSidebarFolder,
  moveProjectInSidebarFolder,
  moveSidebarFolder,
  removeSidebarFolder,
  renameSidebarFolder,
  restoreSidebarFolder,
  SidebarFolders,
  sortSidebarFolderProjects,
  toggleSidebarFolder,
  type SidebarFolderEntries,
  type SidebarFolderProject,
} from "@t3tools/client-runtime/state/sidebar-folders";
import { useGT } from "gt-react";
import { useState } from "react";

import { readLocalStorageValue, useLocalStorage } from "../../hooks/useLocalStorage";
import { randomUUID } from "../../lib/utils";
import { toastManager } from "../ui/toast";
import { stackedThreadToast } from "../ui/toastHelpers";
import type { SidebarFolderMenuId } from "./sidebarFolderMenu";

// Its own key: a frontend without folders rewrites the shared UI state and would drop them.
const SIDEBAR_FOLDERS_KEY = "t3code:sidebar:folders:v1";
const NO_FOLDERS: SidebarFolders = [];

/** The saved folders, for callbacks that must not hold a render's value. */
export function readSidebarFolders() {
  return readLocalStorageValue(SIDEBAR_FOLDERS_KEY, NO_FOLDERS, SidebarFolders);
}

export function useSidebarFolders() {
  const gt = useGT();
  const [folders, setFolders] = useLocalStorage(SIDEBAR_FOLDERS_KEY, NO_FOLDERS, SidebarFolders);
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const createFolder = (entries?: SidebarFolderEntries) => {
    const id = randomUUID();
    const name = gt`New folder`;
    setFolders((current) => addSidebarFolder(current, { id, name }, entries));
    setRenamingId(id);
  };
  const file = (id: string | null, entries: SidebarFolderEntries) =>
    setFolders((current) => fileInSidebarFolder(current, id, entries));

  return {
    folders,
    renamingId,
    startRename: (id: string) => setRenamingId(id),
    finishRename: (id: string, name: string | null) => {
      setRenamingId(null);
      if (name !== null) setFolders((current) => renameSidebarFolder(current, id, name));
    },
    toggleFolder: (id: string) => setFolders((current) => toggleSidebarFolder(current, id)),
    moveFolder: (id: string, targetId: string) =>
      setFolders((current) => moveSidebarFolder(current, id, targetId)),
    /** `names` give the order shown until the first move, which the move starts from. */
    moveProject: (
      id: string,
      project: SidebarFolderProject,
      target: SidebarFolderProject,
      names: ReadonlyMap<string, string>,
    ) =>
      setFolders((current) =>
        moveProjectInSidebarFolder(
          current.find((folder) => folder.id === id)?.ownOrder
            ? current
            : sortSidebarFolderProjects(current, id, names),
          id,
          project,
          target,
        ),
      ),
    sortProjects: (id: string, names: ReadonlyMap<string, string>) =>
      setFolders((current) => sortSidebarFolderProjects(current, id, names)),
    createFolder,
    file,
    fileFromMenu: (choice: SidebarFolderMenuId, entries: SidebarFolderEntries) => {
      if (choice === "folder-new") createFolder(entries);
      else file(choice === "folder-none" ? null : choice.slice("folder:".length), entries);
    },
    deleteFolder: (id: string) => {
      const index = folders.findIndex((folder) => folder.id === id);
      const folder = folders[index];
      if (!folder) return;
      setFolders((current) => removeSidebarFolder(current, id));
      const toastId = toastManager.add(
        stackedThreadToast({
          type: "info",
          title: gt`Deleted folder "${{ name: folder.name }}"`,
          description: gt`Its projects and threads are back in the main list.`,
          actionProps: {
            children: gt`Undo`,
            onClick: () => {
              toastManager.close(toastId);
              setFolders((current) => restoreSidebarFolder(current, folder, index));
            },
          },
        }),
      );
    },
  };
}
