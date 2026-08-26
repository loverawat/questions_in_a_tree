# Future work

Things deliberately deferred, not forgotten.

## Move a folder into another folder

Folders (added to organize tree flows — see `CLAUDE.md`) can currently be
*created* directly at whatever nesting level you're browsing, and *flows*
can be moved between existing folders via the picker on each flow card. What's
**not** implemented yet is re-parenting an existing folder itself — e.g.
dragging "Work" to become a subfolder of "Archive" after the fact.

Left out of the initial implementation because it needs cycle prevention
(stopping you from moving a folder into its own descendant, which would
create an unreachable loop) that the simpler "create at current location" /
"move a flow" operations don't need. If this gets built:

- Add `POST /api/folders/[id]/move` — body `{ parentFolderId }`.
- Before applying, walk the *target* folder's ancestor chain (same technique
  as `TreeContext`'s `folderPath`) and reject if the folder being moved
  appears in it (that's the cycle case) or if the target *is* the folder
  being moved.
- UI: likely the same kind of flat, depth-indented picker already used for
  moving a flow into a folder (`flattenFolders()` in `FlowListView.tsx`),
  reused for folders instead of flows.
