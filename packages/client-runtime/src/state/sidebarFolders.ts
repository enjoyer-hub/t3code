import * as Schema from "effect/Schema";

/** A named sidebar folder that holds whole projects and single threads. */
export const SidebarFolder = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  collapsed: Schema.Boolean,
  /** `<environment id>:<project id>`, which survives renames, moves and regrouping. */
  projects: Schema.Array(Schema.String),
  /** `<environment id>:<thread id>` of threads filed on their own, outside their project. */
  threads: Schema.Array(Schema.String),
});
export type SidebarFolder = typeof SidebarFolder.Type;

export const SidebarFolders = Schema.Array(SidebarFolder);
export type SidebarFolders = typeof SidebarFolders.Type;

export interface SidebarFolderEntries {
  readonly projects?: readonly string[];
  readonly threads?: readonly string[];
}

export function addSidebarFolder(
  folders: SidebarFolders,
  folder: { readonly id: string; readonly name: string },
  entries: SidebarFolderEntries = {},
): SidebarFolders {
  return fileInSidebarFolder(
    [...folders, { ...folder, collapsed: false, projects: [], threads: [] }],
    folder.id,
    entries,
  );
}

export function renameSidebarFolder(
  folders: SidebarFolders,
  id: string,
  name: string,
): SidebarFolders {
  const trimmed = name.trim();
  if (trimmed === "") return folders;
  return folders.map((folder) => (folder.id === id ? { ...folder, name: trimmed } : folder));
}

export function toggleSidebarFolder(folders: SidebarFolders, id: string): SidebarFolders {
  return folders.map((folder) =>
    folder.id === id ? { ...folder, collapsed: !folder.collapsed } : folder,
  );
}

/** Deletes the folder only. What it held goes back to the top level. */
export function removeSidebarFolder(folders: SidebarFolders, id: string): SidebarFolders {
  return folders.filter((folder) => folder.id !== id);
}

/** Undoes a delete. Entries filed elsewhere since then stay where they are now. */
export function restoreSidebarFolder(
  folders: SidebarFolders,
  folder: SidebarFolder,
  index: number,
): SidebarFolders {
  if (folders.some((candidate) => candidate.id === folder.id)) return folders;
  const projects = new Set(folders.flatMap((candidate) => candidate.projects));
  const threads = new Set(folders.flatMap((candidate) => candidate.threads));
  const restored = {
    ...folder,
    projects: folder.projects.filter((key) => !projects.has(key)),
    threads: folder.threads.filter((key) => !threads.has(key)),
  };
  return [...folders.slice(0, index), restored, ...folders.slice(index)];
}

/** Moves a folder to the place of another one. */
export function moveSidebarFolder(
  folders: SidebarFolders,
  id: string,
  targetId: string,
): SidebarFolders {
  const from = folders.findIndex((folder) => folder.id === id);
  const to = folders.findIndex((folder) => folder.id === targetId);
  const moved = folders[from];
  if (!moved || to < 0 || from === to) return folders;
  const rest = folders.filter((folder) => folder !== moved);
  return [...rest.slice(0, to), moved, ...rest.slice(to)];
}

/** Files projects and threads in one folder, or back at the top level when `id` is null. */
export function fileInSidebarFolder(
  folders: SidebarFolders,
  id: string | null,
  entries: SidebarFolderEntries,
): SidebarFolders {
  // Another window can delete the folder while a menu is open. Unfiling then would lose the place.
  if (id !== null && !folders.some((folder) => folder.id === id)) return folders;
  const projects = new Set(entries.projects);
  const threads = new Set(entries.threads);
  if (projects.size + threads.size === 0) return folders;
  return folders.map((folder) => {
    const keptProjects = folder.projects.filter((key) => !projects.has(key));
    const keptThreads = folder.threads.filter((key) => !threads.has(key));
    if (folder.id === id) {
      return {
        ...folder,
        projects: [...keptProjects, ...projects],
        threads: [...keptThreads, ...threads],
      };
    }
    return keptProjects.length === folder.projects.length &&
      keptThreads.length === folder.threads.length
      ? folder
      : { ...folder, projects: keptProjects, threads: keptThreads };
  });
}

export function sidebarFolderOfProject(
  folders: SidebarFolders,
  memberProjectRefs: ReadonlyArray<{ readonly environmentId: string; readonly projectId: string }>,
): SidebarFolder | undefined {
  return folders.find((folder) =>
    memberProjectRefs.some((ref) =>
      folder.projects.includes(`${ref.environmentId}:${ref.projectId}`),
    ),
  );
}

export function sidebarFolderOfThread(
  folders: SidebarFolders,
  threadKey: string,
): SidebarFolder | undefined {
  return folders.find((folder) => folder.threads.includes(threadKey));
}

const SIDEBAR_FOLDER_INITIAL_COUNT = 3;
export const SIDEBAR_FOLDER_PAGE_COUNT = 5;

/**
 * The threads an opened folder lists: a few at first, then one page more per "Show more".
 * The open thread is always listed, also while the folder is closed.
 */
export function previewSidebarFolderThreads<T>(input: {
  readonly threads: readonly T[];
  readonly collapsed: boolean;
  /** How many times "Show more" was used since the folder was opened. */
  readonly pages: number;
  readonly isOpenThread: (thread: T) => boolean;
}): {
  readonly threads: readonly T[];
  readonly hiddenThreads: readonly T[];
  readonly canShowLess: boolean;
} {
  const { threads, collapsed, pages, isOpenThread } = input;
  const split = (count: number) => {
    const tail = threads.slice(count);
    return {
      shown: [...threads.slice(0, count), ...tail.filter(isOpenThread)],
      hidden: tail.filter((thread) => !isOpenThread(thread)),
    };
  };
  const { shown, hidden } = split(
    collapsed ? 0 : SIDEBAR_FOLDER_INITIAL_COUNT + pages * SIDEBAR_FOLDER_PAGE_COUNT,
  );
  return {
    threads: hidden.length === 0 ? threads : shown,
    hiddenThreads: hidden,
    canShowLess:
      !collapsed &&
      pages > 0 &&
      hidden.length === 0 &&
      split(SIDEBAR_FOLDER_INITIAL_COUNT).hidden.length > 0,
  };
}
