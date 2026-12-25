import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { SidebarFolder } from "@t3tools/client-runtime/state/sidebar-folders";
import type { ContextMenuSource } from "@t3tools/contracts";
import { ChevronDownIcon, EllipsisIcon, FolderIcon, FolderOpenIcon } from "lucide-react";
import { useGT } from "gt-react";
import { memo, useState, type DragEvent } from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { Button } from "../ui/button";
import { SidebarFolderDot } from "./SidebarFolderDot";
import { SidebarRenameInput } from "./SidebarRenameInput";

const FOLDER_DRAG_TYPE = "application/x-t3-sidebar-folder";

/** The folder's sidebar tree row; the projects and threads in it name it as their parent. */
export function sidebarUserFolderRowId(folderId: string) {
  return `user-folder:${folderId}`;
}

/** The heading of a folder the user made. Its rows list below it in the same flat list. */
export const SidebarFolderHeader = memo(function SidebarFolderHeader(props: {
  folder: SidebarFolder;
  hiddenThreads: readonly EnvironmentThreadShell[];
  /** Open with nothing in it, so it says what to do. */
  isEmpty: boolean;
  isRenaming: boolean;
  /** A dragged project or folder can drop here. */
  acceptsDrop: boolean;
  onDrop: (folderId: string) => void;
  onDragFolder: (folderId: string | null) => void;
  onToggle: (folderId: string) => void;
  onStartRename: (folderId: string) => void;
  /** Null keeps the current name. */
  onFinishRename: (folderId: string, name: string | null) => void;
  onContextMenu: (
    folderId: string,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const gt = useGT();
  const { folder } = props;
  const [dragOver, setDragOver] = useState(false);
  const [draftName, setDraftName] = useState<string | null>(null);
  if (dragOver && !props.acceptsDrop) setDragOver(false);
  if (draftName !== null && !props.isRenaming) setDraftName(null);
  const rowId = sidebarUserFolderRowId(folder.id);
  const Icon = folder.collapsed ? FolderIcon : FolderOpenIcon;
  const showCount = folder.collapsed && props.hiddenThreads.length > 0;
  const rowClassName =
    "flex h-8 w-full items-center gap-2.5 rounded-(--control-radius) px-(--sidebar-row-content-inset) text-left";

  const emptyHint = props.isEmpty ? (
    <p className="ps-9 pe-2.5 pb-1 text-xs text-sidebar-muted-foreground">
      {gt`Drag projects or threads here`}
    </p>
  ) : null;

  if (props.isRenaming) {
    const name = draftName ?? folder.name;
    return (
      <li data-testid="sidebar-folder" className="mt-2 list-none first:mt-0">
        <div className={rowClassName} data-sidebar-row={rowId}>
          <Icon aria-hidden className="size-4 shrink-0 text-(--sidebar-icon-color)" />
          <SidebarRenameInput
            title={name}
            label={gt`Folder name`}
            onTitleChange={setDraftName}
            onCommit={() => props.onFinishRename(folder.id, name)}
            onCancel={() => props.onFinishRename(folder.id, null)}
          />
        </div>
        {emptyHint}
      </li>
    );
  }
  const allowDrop = (event: DragEvent) => {
    if (!props.acceptsDrop) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDragOver(true);
  };
  return (
    <li
      data-testid="sidebar-folder"
      data-sidebar-folder={folder.id}
      onDragOver={allowDrop}
      onDragLeave={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        )
          return;
        setDragOver(false);
      }}
      onDrop={(event) => {
        if (!props.acceptsDrop) return;
        event.preventDefault();
        setDragOver(false);
        props.onDrop(folder.id);
      }}
      data-thread-move-over={dragOver ? "" : undefined}
      className="group/sidebar-folder relative mt-2 list-none rounded-(--control-radius) first:mt-0 data-thread-move-over:bg-sidebar-row-hover data-thread-move-over:ring-1 data-thread-move-over:ring-inset data-thread-move-over:ring-primary/70"
    >
      <button
        type="button"
        data-sidebar-row={rowId}
        aria-expanded={!folder.collapsed}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(FOLDER_DRAG_TYPE, "");
          event.dataTransfer.effectAllowed = "move";
          props.onDragFolder(folder.id);
        }}
        onDragEnd={() => props.onDragFolder(null)}
        onClick={() => props.onToggle(folder.id)}
        onKeyDown={(event) => {
          if (event.key !== "F2") return;
          event.preventDefault();
          props.onStartRename(folder.id);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          props.onContextMenu(
            folder.id,
            { x: event.clientX, y: event.clientY },
            contextMenuSourceOf(event),
          );
        }}
        className={cn(
          rowClassName,
          "cursor-pointer outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        )}
      >
        <Icon aria-hidden className="size-4 shrink-0 text-(--sidebar-icon-color)" />
        <span
          className="min-w-0 flex-1 truncate text-sm font-semibold text-sidebar-foreground"
          dir={textDirection(folder.name)}
        >
          {folder.name}
        </span>
        <SidebarFolderDot hiddenThreads={props.hiddenThreads} />
        {/* Holds the actions button's place, so showing it moves nothing. */}
        <span className="flex min-w-4 shrink-0 justify-end">
          {showCount ? (
            <span className="text-xs tabular-nums text-sidebar-muted-foreground group-hover/sidebar-folder:invisible group-has-[[data-sidebar-action-for]:focus]/sidebar-folder:invisible pointer-coarse:invisible">
              {props.hiddenThreads.length}
            </span>
          ) : null}
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-3 shrink-0 text-sidebar-muted-foreground transition-transform",
            folder.collapsed && "-rotate-90",
          )}
        />
      </button>
      <span className="absolute top-0 right-6 flex h-8 items-center opacity-0 focus-within:opacity-100 group-hover/sidebar-folder:opacity-100 pointer-coarse:opacity-100">
        <Button
          data-sidebar-action-for={rowId}
          size="icon-xs"
          variant="ghost-muted"
          aria-label={gt`Folder actions for ${{ name: folder.name }}`}
          onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            props.onContextMenu(
              folder.id,
              { x: bounds.left, y: bounds.bottom },
              event.detail === 0 ? "keyboard" : "mouse",
            );
          }}
        >
          <EllipsisIcon aria-hidden />
        </Button>
      </span>
      {emptyHint}
    </li>
  );
});
