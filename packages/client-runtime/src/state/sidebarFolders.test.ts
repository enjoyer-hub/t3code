import { describe, expect, it } from "vite-plus/test";

import {
  addSidebarFolder,
  fileInSidebarFolder,
  moveProjectInSidebarFolder,
  moveSidebarFolder,
  previewSidebarFolderThreads,
  removeSidebarFolder,
  restoreSidebarFolder,
  sortSidebarFolderProjects,
  splitSidebarProjectThreads,
  threadGroupsAcrossProjects,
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

  describe("project order", () => {
    // Project b also exists on a second environment.
    const ordered = addSidebarFolder(
      both,
      { id: "home", name: "Home" },
      { projects: ["env:a", "env:b", "env2:b", "env:c", "env:d"] },
    );
    const order = (folders: typeof ordered) => folders[2]!.projects;
    const all = (keys: string[]) => ({ keys, listedKeys: keys });

    it.each([
      { name: "down", from: ["env:a"], to: ["env:c"], expected: "b b2 c a d" },
      { name: "up", from: ["env:d"], to: ["env:b", "env2:b"], expected: "a d b b2 c" },
      { name: "with its copies", from: ["env:b", "env2:b"], to: ["env:d"], expected: "a c d b b2" },
      { name: "past copies", from: ["env:a"], to: ["env:b", "env2:b"], expected: "b b2 a c d" },
      { name: "nowhere outside", from: ["env:a"], to: ["env:x"], expected: "a b b2 c d" },
    ])("moves a project $name", ({ from, to, expected }) => {
      const moved = moveProjectInSidebarFolder(ordered, "home", all(from), all(to));
      expect(order(moved).map((key) => key.replace("env:", "").replace("env2:b", "b2"))).toEqual(
        expected.split(" "),
      );
      expect(moved.slice(0, 2)).toEqual(ordered.slice(0, 2));
    });

    // regression: a hidden copy's place decided the direction, so the drop changed nothing on screen
    it("moves by the places the projects list at while an environment is hidden", () => {
      const apart = addSidebarFolder(
        [],
        { id: "home", name: "Home" },
        { projects: ["hidden:b", "env:a", "env:b", "env:c"] },
      );
      const moved = moveProjectInSidebarFolder(apart, "home", all(["env:a"]), {
        keys: ["hidden:b", "env:b"],
        listedKeys: ["env:b"],
      });
      expect(moved[0]!.projects).toEqual(["hidden:b", "env:b", "env:a", "env:c"]);
    });

    it("files a new project last and leaves one already there in place", () => {
      const filed = fileInSidebarFolder(ordered, "home", { projects: ["env:a", "env:e"] });
      expect(order(filed)).toEqual(["env:a", "env:b", "env2:b", "env:c", "env:d", "env:e"]);
    });

    it("sorts by name with numbers in number order and unknown projects last", () => {
      const names = new Map([
        ["env:a", "notes"],
        ["env:b", "10 · Review"],
        ["env2:b", "10 · Review"],
        ["env:d", "2 · Draft"],
      ]);
      expect(order(sortSidebarFolderProjects(ordered, "home", names))).toEqual([
        "env:d",
        "env:b",
        "env2:b",
        "env:a",
        "env:c",
      ]);
    });
  });
});

describe("thread groups in projects", () => {
  // Each entry is a thread: its project, then its group. A dot is no group. A "~" thread is loaded
  // but not active, such as a settled one.
  it.each([
    { threads: "a1 a. a1", project: "a", grouped: "a1 a1", single: "a." },
    { threads: "a1 a.", project: "a", grouped: "a1", single: "a." },
    { threads: "a1 b1 a.", project: "a", grouped: "", single: "a1 a." },
    { threads: "a1 b1 a1 a2", project: "a", grouped: "a1 a1 a2", single: "" },
    { threads: "a1 b1 a1", project: "b", grouped: "", single: "b1" },
    { threads: "a1 b1 a1 b1", project: "b", grouped: "b1 b1", single: "" },
    { threads: "a1 ~b1", project: "a", grouped: "", single: "a1" },
    { threads: "a1 ~a1", project: "a", grouped: "a1", single: "" },
  ])("lists $project of $threads: $grouped | $single", ({ threads, project, grouped, single }) => {
    const loaded = threads.split(" ").map((label) => {
      const [at, group] = label.replace("~", "");
      return { label, project: at!, group: group === "." ? null : { id: group! } };
    });
    const split = splitSidebarProjectThreads(
      loaded.filter((thread) => thread.project === project && !thread.label.startsWith("~")),
      threadGroupsAcrossProjects(loaded, (thread) => thread.project),
    );
    const labels = (list: typeof loaded) => list.map(({ label }) => label).join(" ");
    expect([labels(split.grouped), labels(split.single)]).toEqual([grouped, single]);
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
