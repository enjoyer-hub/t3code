import { describe, expect, it } from "vite-plus/test";

import {
  addSidebarFolder,
  fileInSidebarFolder,
  moveSidebarFolder,
  previewSidebarFolderThreads,
  removeSidebarFolder,
  restoreSidebarFolder,
} from "./sidebarFolders.ts";

const work = addSidebarFolder([], { id: "work", name: "Work" }, { projects: ["env:a", "env:b"] });
const both = addSidebarFolder(work, { id: "video", name: "Video" }, { threads: ["env:t1"] });

describe("sidebar folders", () => {
  it("keeps an entry in one folder at a time and leaves the others alone", () => {
    const moved = fileInSidebarFolder(both, "video", { projects: ["env:a"] });
    expect(moved.map((folder) => folder.projects)).toEqual([["env:b"], ["env:a"]]);
    expect(moved[1]!.threads).toEqual(["env:t1"]);
    expect(
      fileInSidebarFolder(moved, null, { projects: ["env:a"] }).map((f) => f.projects),
    ).toEqual([["env:b"], []]);
  });

  it("does not unfile an entry when the chosen folder is gone", () => {
    expect(fileInSidebarFolder(both, "deleted", { projects: ["env:a"] })).toBe(both);
  });

  it("restores a deleted folder in place without taking back what was filed since", () => {
    const deleted = removeSidebarFolder(both, "work");
    const refiled = fileInSidebarFolder(deleted, "video", { projects: ["env:a"] });
    const restored = restoreSidebarFolder(refiled, both[0]!, 0);
    expect(restored.map((folder) => [folder.id, folder.projects])).toEqual([
      ["work", ["env:b"]],
      ["video", ["env:a"]],
    ]);
  });

  it("moves a folder to the place of the one it is dropped on, both ways", () => {
    const three = addSidebarFolder(both, { id: "home", name: "Home" });
    const ids = (folders: typeof three) => folders.map((folder) => folder.id);
    expect(ids(moveSidebarFolder(three, "work", "home"))).toEqual(["video", "home", "work"]);
    expect(ids(moveSidebarFolder(three, "home", "work"))).toEqual(["home", "work", "video"]);
  });
});

describe("previewSidebarFolderThreads", () => {
  const threads = Array.from({ length: 10 }, (_, index) => index);
  const preview = (input: {
    count?: number;
    collapsed?: boolean;
    pages?: number;
    open?: number;
  }) => {
    const result = previewSidebarFolderThreads({
      threads: threads.slice(0, input.count ?? 10),
      collapsed: input.collapsed ?? false,
      pages: input.pages ?? 0,
      isOpenThread: (thread) => thread === input.open,
    });
    return [result.threads, result.hiddenThreads.length, result.canShowLess];
  };

  it.each([
    { name: "three at first", input: {}, expected: [[0, 1, 2], 7, false] },
    { name: "five more", input: { pages: 1 }, expected: [[0, 1, 2, 3, 4, 5, 6, 7], 2, false] },
    { name: "then the rest", input: { pages: 2 }, expected: [threads, 0, true] },
    { name: "no controls when all fit", input: { count: 3 }, expected: [[0, 1, 2], 0, false] },
    { name: "the open thread too", input: { open: 9 }, expected: [[0, 1, 2, 9], 6, false] },
    {
      name: "only the open thread while closed",
      input: { collapsed: true, open: 4 },
      expected: [[4], 9, false],
    },
  ])("lists $name", ({ input, expected }) => {
    expect(preview(input)).toEqual(expected);
  });
});
