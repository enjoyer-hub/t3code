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
  /** True once a project was dragged: `projects` is then the order shown. Otherwise names sort it. */
  ownOrder: Schema.optionalKey(Schema.Boolean),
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

export interface SidebarFolderProject {
  /** The keys of all its copies. They move together. */
  readonly keys: readonly string[];
  /** The keys of the copies that show now. The project lists at the first one's place. */
  readonly listedKeys: readonly string[];
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export const compareSidebarProjectNames = (left: string, right: string) =>
  byName.compare(left, right);

/** Moves a project to the place of another one in the same folder, which keeps that order. */
export function moveProjectInSidebarFolder(
  folders: SidebarFolders,
  id: string,
  project: SidebarFolderProject,
  target: SidebarFolderProject,
): SidebarFolders {
  return folders.map((folder) => {
    if (folder.id !== id) return folder;
    const from = folder.projects.findIndex((key) => project.listedKeys.includes(key));
    const to = folder.projects.findIndex((key) => target.listedKeys.includes(key));
    if (from < 0 || to < 0) return folder;
    const moved = folder.projects.filter((key) => project.keys.includes(key));
    const targets = folder.projects.filter((key) => target.keys.includes(key));
    const isOther = (key: string) => !project.keys.includes(key) && !target.keys.includes(key);
    return {
      ...folder,
      ownOrder: true,
      projects: [
        ...folder.projects.slice(0, to).filter(isOther),
        ...(from < to ? [...targets, ...moved] : [...moved, ...targets]),
        ...folder.projects.slice(to).filter(isOther),
      ],
    };
  });
}

/** Sorts a folder's projects by name, and keeps them so. Ones with no name here, such as deleted ones, go last. */
export function sortSidebarFolderProjects(
  folders: SidebarFolders,
  id: string,
  names: ReadonlyMap<string, string>,
): SidebarFolders {
  return folders.map((folder) =>
    folder.id === id
      ? {
          ...folder,
          ownOrder: false,
          projects: [
            ...folder.projects
              .filter((key) => names.has(key))
              .sort((left, right) => byName.compare(names.get(left)!, names.get(right)!)),
            ...folder.projects.filter((key) => !names.has(key)),
          ],
        }
      : folder,
  );
}

/**
 * Files projects and threads in one folder, or back at the top level when `id` is null. New ones go
 * to the end and ones already in the folder keep their place.
 */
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
    if (folder.id === id) {
      return {
        ...folder,
        projects: [...new Set([...folder.projects, ...projects])],
        threads: [...new Set([...folder.threads, ...threads])],
      };
    }
    const keptProjects = folder.projects.filter((key) => !projects.has(key));
    const keptThreads = folder.threads.filter((key) => !threads.has(key));
    return keptProjects.length === folder.projects.length &&
      keptThreads.length === folder.threads.length
      ? folder
      : { ...folder, projects: keptProjects, threads: keptThreads };
  });
}

type ProjectRefs = ReadonlyArray<{ readonly environmentId: string; readonly projectId: string }>;

/** A project's place in the folder, or -1. A project with several copies has the first one's. */
export function sidebarFolderProjectIndex(folder: SidebarFolder, memberProjectRefs: ProjectRefs) {
  return folder.projects.findIndex((key) =>
    memberProjectRefs.some((ref) => `${ref.environmentId}:${ref.projectId}` === key),
  );
}

export function sidebarFolderOfProject(
  folders: SidebarFolders,
  memberProjectRefs: ProjectRefs,
): SidebarFolder | undefined {
  return folders.find((folder) => sidebarFolderProjectIndex(folder, memberProjectRefs) >= 0);
}

export function sidebarFolderOfThread(
  folders: SidebarFolders,
  threadKey: string,
): SidebarFolder | undefined {
  return folders.find((folder) => folder.threads.includes(threadKey));
}

type Grouped = { readonly group?: { readonly id: string } | null | undefined };

/** The ids of the groups with threads in more than one project. */
export function threadGroupsAcrossProjects<T extends Grouped>(
  threads: readonly T[],
  projectOf: (thread: T) => string,
): ReadonlySet<string> {
  const projects = new Map<string, string>();
  const across = new Set<string>();
  for (const thread of threads) {
    if (!thread.group) continue;
    const project = projectOf(thread);
    const first = projects.get(thread.group.id) ?? project;
    projects.set(thread.group.id, first);
    if (first !== project) across.add(thread.group.id);
  }
  return across;
}

/**
 * Splits one project's threads into those under a group heading and the rest. A thread that has the
 * others of its group in other projects gets no heading: it would name work that is not listed here.
 */
export function splitSidebarProjectThreads<T extends Grouped>(
  threads: readonly T[],
  acrossProjects: ReadonlySet<string>,
) {
  const counts = new Map<string, number>();
  for (const { group } of threads) if (group) counts.set(group.id, (counts.get(group.id) ?? 0) + 1);
  const grouped: T[] = [];
  const single: T[] = [];
  for (const thread of threads) {
    const { group } = thread;
    const headed = group && (counts.get(group.id)! > 1 || !acrossProjects.has(group.id));
    (headed ? grouped : single).push(thread);
  }
  return { grouped, single };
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
