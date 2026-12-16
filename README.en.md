<p align="right"><a href="./README.md">中文</a></p>

# <p align="center">BiliShelf</p>

<p align="center"><em style="font-size:0.2rem;">Introduction, what I want to say:</em></p>
<p align="center">
Have you ever felt frustrated by Bilibili's favorites limits or the weak search experience? I don't know how many people feel the same way I do, but I kept running into the same problems: I could remember keywords from a video I had watched before, yet still couldn't find it again. And once the favorite-folder limit was reached, people were forced into awkward workarounds: saving things in browser bookmarks on desktop, relying on screenshots on mobile, or even deleting old favorites they still cared about.
</p>

---

- A local-first browser extension for managing Bilibili favorites.
- It stores video metadata, folder relations, and tags locally, solves the limits of native Bilibili favorites and their weak search experience, and provides more flexible organization, search, sync, and backup workflows than the default Bilibili experience.
- Please read all notes carefully.

<img width="2226" height="1244" alt="81ff08f39016bb45b874f38d14e1dff8" src="https://github.com/user-attachments/assets/f1a1cd67-65ab-4caf-8ad0-a23bb4ca7d27" />

## What It Solves

BiliShelf is mainly built to solve these common problems:

- Native Bilibili favorites have limited quantity, hierarchy, and management flexibility
- You may want to search videos more precisely by title, uploader, description, tags, or date range
- A single video may belong to multiple organization dimensions and needs to be managed across folders
- When a video becomes unavailable, you may be left with only a dead link and no title, cover, or context
- You may want to keep your favorite data locally for the long term, with export, backup, and restore support

## Current Features

- Local-first: data is stored locally in the browser by default
- Folder management: create, rename, sort, describe, delete, and restore from trash
- Folder groups: assign group names to folders, collapse / expand groups, and keep Ungrouped separate
- AI organization: generate a classification plan for a selected scope from natural-language requirements, review it before applying, and retain snapshots for undo
- Article / dynamic favorites: save content from Bilibili article pages and `t.bilibili.com` posts/reposts (preserving repost context and `cvId`), organized in article folders separate from video folders
- Comment favorites: save comments from video pages, Watch Later pages, and article pages, including comment images and original-comment links
- Custom tags: manage tags and use existing tags for autocomplete / selection while favoriting
- Tag management: search tags and sort them by name, usage count, or creation time in either direction
- Search capabilities:
  - global keyword search
  - filter by title, uploader, description, Bilibili tags, and custom tags
  - filter by date range
- Batch operations: move, copy, and delete videos
- Floating favorite panel: save videos directly from Bilibili video pages into local folders
- Quick favorite shortcut: default is `Ctrl+Alt+1`, then press `Enter` to confirm
- Folder playlist playback: open playable videos from the current folder in sequence
- Followed UPs: batch import the current account's followed creators and quickly search / jump to their spaces inside the extension
- Sync import:
  - supports selecting Bilibili favorite folders and syncing them into local storage
  - processes folders one by one in the current list order instead of sending all requests at once
  - supports resume, automatic cooldown, and throttling strategies that try to reduce risk-control triggers
- Favorite-action listener: enabled by default; watches favorite and unfavorite actions on Bilibili and reconciles locally, with an independent toggle for deletion sync
- Update check & alerts: checks GitHub Releases and extension stores with toolbar `NEW` badge, notifications, release-notes preview, and browser-matched package links
- Video detail cards for saved videos, reducing the "I know I saved something, but I no longer know what it was" problem after invalidation
- Import / export: supports `JSON` / `CSV`
- WebDAV backup: it is recommended to create the target directory in advance; supports configuration, connectivity testing, backup upload, download, and restore
- Management-center experience: supports dark / light themes and CN / EN switching

## Installation

### Method 1: Regular Users

1. Download:
   Store versions usually lag behind GitHub Releases.

   Extension stores:
   - Edge: `[https://microsoftedge.microsoft.com/addons/detail/bilishelf-manager/](https://microsoftedge.microsoft.com/addons/detail/bilishelf-manager/cnenidkjccfkjjbkcmkkbgjilhohpjbi)`
   - Firefox: `https://addons.mozilla.org/en-GB/firefox/addon/bilishelf/`

   GitHub Releases:
   - `https://github.com/TLRKFXE/BiliShelf/releases`
   <!-- bilishelf-store-version: edge=1.0.1.1; firefox=1.0.1.1 -->
   - Current store versions: Edge v1.0.1.1; Firefox v1.0.1.1

   After downloading the package, unzip it and install it from your browser's extension manager:
   - Chromium-based browsers (Chrome / Edge / Brave / Arc, etc.): enable Developer Mode, then choose `Load unpacked` and point it to the extension directory
   - Firefox: install it through `about:debugging` or `Install Add-on From File`

2. Open any Bilibili video page and start saving with the floating panel or shortcut
3. Click the extension entry in the browser toolbar to open the management center

### Method 2: Development / Build

Install root dependencies:

```bash
pnpm install
```

Install frontend and extension dependencies:

```bash
pnpm --dir frontend install
pnpm --dir extension install
```

Start extension dev mode:

```bash
pnpm ext:dev
```

Build all three browser targets:

```bash
pnpm ext:build:all
```

Package all three browser targets:

```bash
pnpm ext:zip:all
```

## Changelog

The full release history has moved to [CHANGELOG.md](./CHANGELOG.md). You can also find release notes and packaged builds on [GitHub Releases](https://github.com/TLRKFXE/BiliShelf/releases).

## ⚠️ Notes

- Sync import can still be affected by Bilibili risk control, so a 100% trigger-free experience cannot be guaranteed
- If you encounter `412`:
  - first make sure you do not have duplicate manager tabs, multiple browser profiles, or stale extension instances still running
  - close those related pages, wait a moment, then reopen the extension and try again
- If WebDAV connectivity testing returns `409`:
  - it usually means the target path already exists but is not the expected directory structure, or the server does not allow the current write pattern
  - make sure you entered a directory path rather than a file path, and confirm that the account has permission to create and delete probe files in that location
- Regular exports are recommended to avoid accidental local data loss
- Pure local storage: personal favorite data is not uploaded, so privacy risk is relatively low
- If you run into problems, please open an `Issue`. Contributions through `PR`s are also welcome

## Project Structure

```text
bili-like/
├─ frontend/                 # Management center frontend (Vue 3 + TypeScript + Composables)
├─ extension/                # Browser extension (WXT: Chrome/Edge MV3 + Firefox MV2)
│  ├─ background/            # Background domain modules (storage/sync/AI/WebDAV/updater/router)
│  └─ content/               # Content script modules (parsers/collector/comments/playback overlay)
├─ scripts/                  # Version & release helper scripts (bump-version.mjs)
├─ .github/workflows/        # CI verification & automated Release workflows
├─ CHANGELOG.md
├─ README.md
└─ README.en.md
```

## Tech Stack

- Frontend (`frontend/`): Vue 3, TypeScript, Vite, Pinia, Vue Router, Tailwind CSS, shadcn-vue, vue-toastification
- Extension (`extension/`): WXT (Chrome / Edge MV3 + Firefox MV2 builds), Background + IndexedDB local data layer, Content / Popup (TS / JS)
- Build and engineering: pnpm, Vite, WXT, Node.js Test Runner, GitHub Actions CI/CD

## Thank you for your support

<img width="360" height="540" alt="3fe7edd8edbedf9cd0bd527376cf265e" src="https://github.com/user-attachments/assets/fe14c07b-8a25-4a8f-9872-7e2d8cb547a6" />
<img width="371" height="505" alt="41e01d51624c86f8b998a15284a7ed48" src="https://github.com/user-attachments/assets/61db8e6c-4f8d-4259-8349-dbcb50a870a3" />

## License

MIT © TLRK
