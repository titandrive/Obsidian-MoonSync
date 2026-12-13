# MoonSync

Sync your reading highlights, notes, and progress from **Moon+ Reader** and **KOReader** to **Obsidian** and **[Hardcover.app](https://hardcover.app)**.

> [!NOTE]
> MoonSync is a **desktop-only** plugin. It requires access to your reader's sync folder on disk (via Dropbox, WebDAV, or FTP for Moon+ Reader; via the [syncest](https://github.com/titandrive/syncest) companion tool for KOReader), which is not available on mobile.

<img src="assets/BookScreenshot.png" alt="Book note example" width="420">

## Features

- **Moon+ Reader & KOReader Support** — Sync highlights, progress, and metadata from both Moon+ Reader and KOReader
- **Obsidian Sync** — Automatically create and update book notes with highlights, reading progress, covers, and metadata
- **Hardcover Sync** — Push reading status and progress to [Hardcover.app](https://hardcover.app) so your library stays up to date across platforms, including exact ISBN-based book matching for KOReader books
- **Rich Metadata** — Book covers, descriptions, genres, series info, reading time, and ratings — sourced from [Hardcover](https://hardcover.app) (recommended), your reader's sync data, or Google Books and Open Library as a fallback
- **Book Browser** — An Obsidian base of your whole library: cover cards in tabs, a table, and an Insights tab with reading stats. Add the [MoonSync Book Browser](https://github.com/titandrive/MoonSync-Book-Browser) plugin for toolbar search, cover badges and Insights
- **Highlight Colors** — Preserve highlight colors as styled callouts
- **File Watcher** — Automatically sync when reader cache files change (ideal for always-on servers)
- **Smart Updates** — Only syncs when highlights or progress actually change
- **Manual Book Notes** — Track books read outside of Moon+ Reader or KOReader with manually created notes

## How It Works

Moon+ Reader syncs your reading data to the cloud (Dropbox, WebDAV, or FTP). KOReader's sync data is exported to a local folder by the [syncest](https://github.com/titandrive/syncest) companion tool. MoonSync reads that data and creates rich book notes in Obsidian. If Hardcover sync is enabled, it also updates your reading status there.

**Data flow:** Moon+ Reader → Cloud Sync → MoonSync → Obsidian + Hardcover

**Data flow:** KOReader → [syncest](https://github.com/titandrive/syncest) → MoonSync → Obsidian + Hardcover

## KOReader Support

MoonSync supports [KOReader](https://koreader.rocks/), the open-source e-reader for e-ink devices. KOReader has its own cloud sync, but MoonSync doesn't read that format directly — it requires a companion tool, **[syncest](https://github.com/titandrive/syncest)**, to export your highlights and progress into a folder MoonSync can read.

To use MoonSync with KOReader:
1. Set up [syncest](https://github.com/titandrive/syncest) to export your KOReader library — see that repo for setup instructions
2. In MoonSync settings, set the **KOReader Sync Path** to the folder syncest writes to
3. Run syncest to export your latest highlights and progress before syncing MoonSync (unless your syncest setup runs automatically)

MoonSync discovers books by scanning the `sync/<bookHash>/` subfolders syncest creates directly — each folder's `progress.json`, `annotations.json`, and metadata sidecar (`_<title>.json`) together describe one book. Covers are read from the matching `books/<bookHash>/` folder.

KOReader notes are stored in a `Books/KOReader/` subfolder, separate from Moon+ Reader notes (`Books/MoonReader/`), so the two libraries stay organized independently.

### KOReader Highlight Behavior

- Plain bookmarks (KOReader auto-labels these "in CHAPTER X" with no highlighted text) are skipped — they carry no substance. A bookmark with a note attached is still kept.
- Deleting a highlight in KOReader removes the corresponding entry from Hardcover's reading journal on your next sync (not just locally) — MoonSync tracks each highlight by its own stable id, not just a timestamp cutoff.
- Reading status (reading / finished / unread) is read from syncest's `progress.json` if present, otherwise estimated from progress percentage. "Did not finish" can't be estimated this way — an abandoned book and one still being read can sit at the same percentage — so that status requires an explicit signal from syncest.
- If a book has an ISBN available, MoonSync matches it to Hardcover by ISBN first — an exact match with no fuzzy title/author guessing involved — before falling back to search.

## Moon+ Reader — How It Works

### Sync My Shelf (Recommended)

For the best experience with Moon+ Reader, enable **"Sync books across devices"** (also called "Sync my shelf") in Moon Reader's sync settings. This creates a `books.sync` file that contains your full Moon Reader library with rich metadata.

When enabled, MoonSync gets the following data locally from your sync folder:

| Data | Source |
|---|---|
| Book title | Epub/PDF internal metadata (more accurate than filename) |
| Author | Epub/PDF internal metadata |
| Description | Epub/PDF internal metadata |
| Genres | Moon Reader category tags |
| Series & series number | Moon Reader category tags |
| Reading time | Moon Reader backup statistics |
| Words read | Moon Reader backup statistics |
| Book covers | Moon Reader extracted covers |
| Reading progress | Moon Reader cache files |
| Highlights & notes | Moon Reader cache files |
| Favorite status | Moon Reader shelf data |
| Date added | Moon Reader shelf data |

This is the recommended way to use MoonSync — syncing is faster since less data needs to be fetched from the network.

However, ebook files often contain poorly formatted or incorrect metadata (wrong titles, missing authors, inconsistent formatting). MoonSync uses external metadata providers — **[Hardcover](https://hardcover.app)** (recommended), **Google Books**, or **Open Library** — to cross-reference and correct this data, ensuring your book notes have clean, accurate titles, descriptions, covers, and genres.

### Without Sync My Shelf

If "Sync my shelf" is not enabled, MoonSync falls back to discovering books from Moon Reader's cache files (`.an` and `.po` files). All metadata is fetched from **[Hardcover](https://hardcover.app)** (if enabled, recommended), **Google Books**, or **Open Library**.

### What Gets Synced

| To Obsidian | To Hardcover |
|---|---|
| Book highlights with timestamps and colors | Reading status (Want to Read, Currently Reading, Read) |
| Reading progress (percentage and chapter/page) | Reading progress (page count) |
| Book metadata (title, author, publisher, genres, series) | Book matched by title/author, or by ISBN for KOReader |
| Book covers and descriptions | |
| Reading time and statistics | |

### Requirements

- [Moon+ Reader](https://play.google.com/store/apps/details?id=com.flyersoft.moonreader) and/or [KOReader](https://koreader.rocks/) with [syncest](https://github.com/titandrive/syncest)
- [Dropbox Desktop App](https://www.dropbox.com/desktop) or mounted WebDAV/FTP server (required for Moon+ Reader)
- [Obsidian](https://obsidian.md/download)
- [BRAT](https://github.com/TfTHacker/obsidian42-brat)

## Installation
MoonSync can be installed either via the BRAT Plugin (recommended) or via a custom install.

*This plugin has been submitted as a community plugin and is pending review*

### BRAT Installation
Using BRAT is the recommended, and easiest, way to install custom Obsidian plugins that are not available in the Obsidian Community Store.

1. Install BRAT via community plugins.
2. Open BRAT and select "Add Beta Plugin"
3. Paste `https://github.com/titandrive/Obsidian-MoonSync` into the text bar
4. Click "Add Plugin"
5. Configure MoonSync (see below)

MoonSync is now installed and BRAT will automatically keep track of updates for you

### Custom Installation
1. Browse to MoonSync [Releases](https://github.com/titandrive/Obsidian-MoonSync/releases)
2. Download the latest release
3. Extract the release and copy it to your obsidian vault: `.../MyVault/.obsidian/plugins/MoonSync`
4. Restart Obsidian
5. Enable MoonSync in Settings/Community Plugins
6. Configure MoonSync (see below)

## How to Sync

### Configuring Automatic Sync
Once MoonSync is installed, you will need to configure it before it can complete its first sync.
1. Open up Settings → Community Plugins → MoonSync
2. Enable MoonSync
3. Click on the settings Cog to open up MoonSync settings.
4. Under configuration, browse to your Moon+ Reader sync folder on your computer. For Dropbox this is typically `.../Dropbox/Apps/Books/`. For WebDAV/FTP, point it to your mounted server. MoonSync will validate that it can find the correct cache files.
5. If using KOReader, set the **KOReader Sync Path** to the folder [syncest](https://github.com/titandrive/syncest) writes to.
6. Press Sync

<img src="assets/validate.png" alt="Validate" width="500">

By default, MoonSync will now sync your books anytime you open Obsidian. You can also trigger a manual sync at anytime via the ribbon menu shortcut or Command Palette (see below).

### Setting Up Moon+ Reader for Best Results

For the richest and most accurate metadata, configure Moon+ Reader as follows:

1. **Enable cloud sync** — In Moon Reader, go to Misc → Sync to cloud and configure your sync provider (Dropbox, WebDAV, or FTP)
2. **Enable "Sync books across devices"** — This is the key setting. It creates the `books.sync` file that MoonSync uses for offline metadata. Found in Misc → Sync to cloud → Sync books across devices.
3. **Enable "Track books without highlights"** in MoonSync settings — This allows MoonSync to discover all books in your library, not just ones with highlights.

With all three enabled, every book in your Moon+ Reader library will appear in Obsidian with full metadata, even if you haven't made any highlights yet.

### Setting Up Hardcover

MoonSync integrates with [Hardcover.app](https://hardcover.app), a modern book tracking platform. Even if you don't use Hardcover to track your reading, enabling it is **recommended** as it provides significantly better metadata than Google Books or Open Library — including more accurate titles, descriptions, genres, and cover images.

1. Create a [Hardcover](https://hardcover.app) account if you don't have one
2. Go to the [API Getting Started](https://docs.hardcover.app/api/getting-started/) page and get your bearer token
3. In MoonSync settings, go to the **Hardcover** tab
4. Enable Hardcover and paste your API token
5. Click **Test** to verify the connection

#### Metadata Only (No Progress Sync)

If you just want better metadata without syncing your reading progress to Hardcover, enable Hardcover and paste your token but turn **off** "Sync reading progress." MoonSync will use Hardcover as the primary metadata source for book titles, descriptions, genres, covers, and more — without updating your Hardcover library.

#### With Progress Sync

With "Sync reading progress" enabled, MoonSync also updates your Hardcover library after each sync:
- **0% progress** → Want to Read
- **1–98% progress** → Currently Reading
- **99%+ progress** → Read
- Books without progress data are skipped

MoonSync searches Hardcover by ISBN first when one is available (KOReader books via syncest), otherwise by title, to find matching books. Once matched, the `hardcover_id` is saved to your note's frontmatter so future syncs are instant. If the wrong book is matched, use the **Update Hardcover Link** command to correct it.

#### My Notes
Every book note contains a section called "My Notes". You can add your own thoughts and notes here. As your reading progresses, MoonSync will continue to update your reading progress and add new highlights. Anything added in "My Notes" will be preserved.

#### Typical Sync Workflow
1. Read your book and make highlights in Moon+ Reader or KOReader
2. Sync your progress to the cloud:
   - **Moon+ Reader**: trigger a sync to Dropbox/WebDAV/FTP from within the app
   - **KOReader**: run [syncest](https://github.com/titandrive/syncest) to export your latest highlights and progress
3. Trigger MoonSync by opening Obsidian or clicking the ribbon button
4. Your highlights and reading progress should immediately become available

#### FTP/WebDAV Support
Although Dropbox is the easiest way to sync your notes, Moon+ Reader also supports syncing via WebDAV or FTP. This requires you to have your own WebDAV or FTP server and is therefore a bit more involved to get working. MoonSync has been tested and works perfectly using a selfhosted server such as [SFTPGo](https://github.com/drakkan/sftpgo).

### Manual Book Sync
If you do not want to use automatic syncing, MoonSync also supports manual exports.

First, export your notes:
1. While viewing a book in Moon Reader, open up the Bookmarks bar. You should see all of your existing notes and highlights
2. Click the share button then "Share notes & highlights (TXT)"
3. Share the notes to Obsidian.
*Note: It does not matter where the note is created. It does not need to be made in the /books directory.*
4. Choose a note in Obsidian to save it to.

Once you have exported your notes, you can import it using the command palette:
1. Open the note that you just created.
2. While viewing the note, open the Command Palette (`Cmd/Ctrl + P`)
3. Choose `MoonSync: Import Note`
4. MoonSync will automatically create a new book note, find matching metadata, and update the Book Browser.

## Custom & Manual Books
Sometimes you may have books you wish to keep track of that you read outside of Moon+ Reader or KOReader. MoonSync supports creating custom book notes and tracking manually created notes in your Book Browser.

### Creating a Book Note
1. Open the Command Palette and select `MoonSync: Create Book Note`
2. Search for your book in the search prompt
3. Select your book

MoonSync will import all available metadata and create a new book note in `/Books`. You can then enter your favorite highlights and notes. If in the future you begin reading that same book in Moon+ Reader or KOReader and make highlights, MoonSync will intelligently update the note so you won't lose your past notes.

### Organizing Manual Notes

If you have existing notes with `manual_note: true` in their frontmatter, MoonSync can automatically organize them into a `Books/Manual Notes/` subfolder. Enable **Organize Manual Books** in settings — the migration runs immediately when the toggle is turned on, no sync required.

Manual notes are still included in the Book Browser regardless of whether they're organized into a subfolder.

## Command Palette

MoonSync provides several commands accessible via the command palette (`Cmd/Ctrl + P`):

<img src="assets/CommandPalette.png" alt="Command Palette" width="420">

### Sync Now
Synchronize all books from Moon+ Reader and KOReader. Only updates notes when highlights or progress have changed.

### Import Note
Import highlights from a manual Moon Reader export. Useful for one-time imports or when cloud sync isn't available.

### Create Book Note
Create a new book note. The command opens up a search modal to find the book via Hardcover or Google Books. It then creates a new note for it.

### Fetch Book Cover
Re-fetch the cover image for the current note. Useful if a cover is missing or you have a different edition you prefer. Covers can be selected via search or by importing from a url.

### Fetch Book Metadata
Replace all metadata for the current note by selecting from search results. Updates title, author, cover, description, publisher, page count, genres, series, and language. Also sets `custom_metadata: true` to prevent future syncs from overwriting your selection.

### Update Hardcover Link
Manually set the Hardcover book for the current note. Paste a Hardcover URL (e.g. `https://hardcover.app/books/the-man-in-the-high-castle`) and MoonSync will update the `hardcover_id` and `hardcover_url` in frontmatter and immediately sync your reading progress. Useful when the automatic match picks the wrong book or edition. This command only appears when Hardcover sync is enabled.

## Settings
MoonSync has a variety of settings to customize how the plugin works. Default settings should work for most readers but are available so you can tailor it to your preferences.

### Configuration Tab
These settings configure how MoonSync works.
#### Configuration
- **Moon Reader Sync Path** - path to your Moon+ Reader sync folder (Dropbox, mounted WebDAV, or FTP). For Dropbox this is typically `.../Dropbox/Apps/Books`. The plugin automatically looks for the hidden `.Moon+/Cache` folder inside.
- **KOReader Sync Path** - path to the folder [syncest](https://github.com/titandrive/syncest) exports your KOReader library to (contains `sync/` and `books/` subfolders).
- **Output Folder** - Where your book notes will be stored. Default: `/Books`. Moon+ Reader notes go into a `MoonReader/` subfolder, KOReader notes into `KOReader/`, and manual notes into `Manual Notes/` (if organizing is enabled).

#### Sync Options
- **Sync Now** - Trigger manual sync
- **Sync on Startup** - Automatically sync when Obsidian starts
- **Show Ribbon Icon** - Show sync button in the ribbon menu
- **Track Books Without Highlights** - Track all books in your library, not just ones with highlights. When "Sync my shelf" is enabled in Moon Reader, this discovers your entire library from the sync data.
- **Automatic Sync** - Automatically sync when Moon+ Reader or KOReader sync files are updated. Best suited when Obsidian is hosted on an always-on server. Uses a 3-second debounce to batch rapid file writes.

#### Maintenance
- **Organize Manual Books** - Move notes with `manual_note: true` in their frontmatter into a `Books/Manual Notes/` subfolder. Applies immediately when the toggle is enabled.
- **Force Resync All Books** - Clears the metadata cache and resyncs all books with the latest data. Useful after plugin updates or if you want to regenerate all notes with the latest enrichment data.

### Content Tab
These settings configure what information is shown in your book notes.

#### Note Content
- **Show Description** - Include book description (from sync data or Google Books/Open Library)
- **Show Reading Progress** - Include progress percentage, current chapter, and date last read
- **Show Highlight Colors** - Use different callout styles based on highlight color
- **Show Book Covers** - Include book covers

Note: Enabling/disabling these options will show/hide the feature in real time.

#### Highlight Sorting
- **Sort Order** - Control how highlights are ordered in your book notes: by position in book (first to last or last to first) or by date added (oldest first or newest first). Default: Position in book (first to last).
- **Regenerate All Notes** - Force all book notes to be rewritten with the current settings. Useful after changing the sort order.

### Vocabulary

With KOReader enabled, MoonSync also brings in the words you look up in KOReader's **Vocabulary builder** (syncest uploads them as `vocab.json`). Each word gets a note in `Books/KOReader/Vocabulary/` with:

- Its definition and part of speech, from Merriam-Webster when you have a dictionary key (or the Synonymous plugin's key), otherwise from the Free Dictionary
- The sentence you found it in, and a link to the book's note
- When you added it and how often you've reviewed it in KOReader

Your own notes under **My notes** are kept across syncs. Each word is looked up once (up to 150 new words per sync). The Book Browser's **Words** tab lists them all. KOReader doesn't record the page a word was on, so there's no page number.

Each book note also gets a **Vocabulary** section, above My notes, listing the words from that book with their definition and the sentence they came from. When you delete a word from the Vocabulary builder (syncest 1.2.17 or later), its note goes to Obsidian's trash and it's removed from the book's section and the Words tab.

The Words tab has a **Learn** button on each word (MoonSync Book Browser 1.0.4 or later). A learned word moves to the tab's Learned side and its note stays; on its next sync MoonSync deletes it from KOReader's Vocabulary builder (through syncest, 1.2.17 or later) and from its book's Vocabulary section, which goes away once a book has no words left. **Undo** moves it back to Learning.

Settings (KOReader tab): **Sync vocabulary** turns it on or off, and **Merriam-Webster dictionary key** sets the key.

### Book Browser Tab
- **Generate Book Browser** - Control whether MoonSync generates the Book Browser base. MoonSync, by default, creates it on first sync. Disabling this will delete the base file.
- **Book Browser Name** - By default, the base is named `Book Browser`. You can change the name here.

### Hardcover Tab
- **Enable Hardcover** - Use Hardcover as a metadata source and optionally sync reading progress. Recommended for all users — provides better titles, descriptions, genres, and covers than Google Books or Open Library
- **API Token** - Your Hardcover bearer token
- **Test Connection** - Verify your token is working
- **Sync Reading Progress** - When enabled, MoonSync pushes your reading status and progress to your Hardcover library after each sync. Turn this off if you only want Hardcover for metadata
- **Sync Highlights** - When enabled, MoonSync pushes your highlights and notes to Hardcover's reading journal. For KOReader, deleting a highlight also removes it from Hardcover on your next sync.

### About the Book Browser

MoonSync generates a base, `Book Browser.base`, in your books folder. It updates after each sync. Its tabs:

- **All books** - Cover cards for every book, A to Z, with the author and progress under each title
- **Reading** - Books marked Currently reading on Hardcover, most recently read first
- **Finished** - Books marked Read on Hardcover, grouped by the year you finished them
- **By author** - Books grouped by author
- **Quotes** - Your highlights, book by book, most highlighted books first (drawn by the Book Browser plugin)
- **Table** - Title, author, status, progress, highlights, last read, series, genres, pages, published date and source
- **Insights** - Totals (books, finished, reading, highlights, pages read), what you're reading now, books finished per year, top authors, genres and series, publication decades, longest books, and highlights per book and author. Click a tile to switch tabs, a bar to pick one of its books, or a title to open it

Reading status comes from Hardcover, not from progress: mark a book read, paused or did-not-finish there and MoonSync copies it into the note as `hardcover_status`. Hardcover can't notify MoonSync, so the status is pulled on every sync, when you open the Book Browser (at most every 5 minutes), and with the **Refresh Hardcover status** command. Notes not linked to Hardcover, such as manual notes, take the status of the book in your Hardcover library with the same title and author; only books in neither show "No status". Nothing is ever pushed to Hardcover from a note matched this way.

The same pull writes `hardcover_pages`, the book's printed page count on Hardcover (the edition you picked there, if any). A note's `page_count` can be off: for KOReader books it was the number of pages on your screen, which grows with the font size, and Google Books or Open Library sometimes return another edition or a collection. The Book Browser's Pages column and Insights use `hardcover_pages` when a note has it.

The MoonSync Book Browser plugin draws a Quotes tab in the base: your highlights, book by book or all together, with search and Copy.

It also writes `hardcover_rating`, your rating on Hardcover (0.5 to 5), and removes it when you clear the rating there. The Book Browser's Table has a Rating column. The MoonSync Book Browser plugin shows the stars on each cover and can filter All books and Finished by rating; MoonSync keeps that filter when it rewrites the base.

MoonSync only creates the base; on its own it shows as a plain base, and the Insights tab needs the companion plugin. Install [MoonSync Book Browser](https://github.com/titandrive/MoonSync-Book-Browser) on every device you browse your books on (including phones, where MoonSync itself doesn't run) for a plain toolbar with an always-open search box (Ctrl+F, or the **Search books** command), status and highlight badges on each cover, and the Insights tab.

Earlier versions made a `1. Library Index` note and a `2. Books Database` base. The Book Browser replaces both: when you update, MoonSync moves them to the trash and creates the Book Browser.

## FAQ

<details>
<summary>Do I need a Hardcover account?</summary>

No, but it's recommended. Hardcover provides significantly better metadata (titles, descriptions, genres, covers) than the fallback sources (Google Books, Open Library). You can use it for metadata only without syncing your reading progress.
</details>

<details>
<summary>Does MoonSync work on mobile?</summary>

Not currently. MoonSync requires access to your reader's sync folder on disk (via Dropbox, WebDAV, or FTP for Moon+ Reader, or the syncest export folder for KOReader), which is only available on desktop.
</details>

<details>
<summary>Does MoonSync work with Moon Reader Free or only Pro?</summary>

Cloud sync (Dropbox, WebDAV, FTP) is a Pro-only feature, so automatic syncing requires Moon Reader Pro. With the free version, you can still use MoonSync's manual export/import workflow — share your highlights as text from Moon Reader and import them via the "Import Note" command.
</details>

<details>
<summary>Does MoonSync support KOReader?</summary>

Yes. MoonSync supports [KOReader](https://koreader.rocks/), but requires the **[syncest](https://github.com/titandrive/syncest)** companion tool to export your KOReader library into a folder MoonSync can read — MoonSync doesn't read KOReader's own cloud sync format directly. Point the **KOReader Sync Path** setting at that folder and MoonSync will pick up highlights, progress, and metadata. KOReader notes are stored in `Books/KOReader/` and Moon+ Reader notes in `Books/MoonReader/`.
</details>

<details>
<summary>Can I use MoonSync with Kindle or other e-readers?</summary>

No. MoonSync is designed specifically for Moon+ Reader and KOReader. It reads the file formats/export data unique to those apps.
</details>

<details>
<summary>Does MoonSync support PDFs?</summary>

Yes. Both Moon+ Reader and KOReader support PDFs, and MoonSync will pick up highlights and progress from PDF files just like EPUBs.
</details>

<details>
<summary>Will MoonSync overwrite my notes?</summary>

MoonSync preserves anything you write in the "My Notes" section of each book note. It only updates metadata, highlights, and progress. If you manually set metadata via "Fetch Book Metadata," it sets `custom_metadata: true` to prevent future syncs from overwriting your selection.
</details>

<details>
<summary>What happens if I delete a highlight in Moon Reader or KOReader?</summary>

MoonSync reflects your reader's data — if you delete a highlight and sync, it will be removed from your Obsidian note as well. For KOReader specifically, it's also removed from Hardcover's reading journal if you have highlight sync enabled (as long as that highlight was originally synced under MoonSync 2.0.7 or later).
</details>

<details>
<summary>What happens if I delete a book or its sync data from Moon Reader/KOReader?</summary>

Nothing. Your Obsidian book notes are independent files — MoonSync will never delete or modify them just because the source data is gone. They remain in your vault as-is.
</details>

<details>
<summary>How often does MoonSync sync?</summary>

By default, MoonSync syncs once when Obsidian starts. You can also trigger a manual sync anytime via the ribbon icon or command palette. If you enable "Automatic Sync," it watches your sync folder(s) for changes and syncs within a few seconds of Moon Reader or KOReader/syncest updating its files.
</details>

<details>
<summary>Can I customize the book note format?</summary>

You can toggle individual sections on or off (description, progress, covers, highlight colors) and change the highlight sort order in settings. Full template customization is not currently supported.
</details>

<details>
<summary>How does Hardcover progress sync work?</summary>

Whenever your progress changes in Moon+ Reader or KOReader, and Hardcover sync is enabled, MoonSync will push that to Hardcover. Your progress (percent and page number) will be reflected in Hardcover. It will also update the reading status of books (Currently Reading, Read) automatically. When a book changes from 0%, it will update the status from Want to Read to Currently Reading. When the progress gets to 99%, the book will be marked as Read.

</details>


## Privacy & Security

- **Read-only access**: MoonSync only reads from your sync folder(s). It never modifies your Moon+ Reader data, and never writes back to the folder syncest exports your KOReader data to.
- **Local processing**: All data stays on your machine. Highlights and reading progress are read locally from your sync folder. Metadata and covers are fetched from external APIs (Hardcover, Google Books, Open Library) and cached locally.
- **Caching**: API responses are cached locally to minimize external requests.

## Troubleshooting

### "No annotation files found"
- Ensure Moon+ Reader has cloud sync enabled
- Check that highlights exist and have synced to your sync folder
- Depending on your device, and settings, you may have to trigger a manual sync in Moon Reader (Sync to Cloud)
- Verify the path points to the folder containing `.Moon+` (e.g. `Dropbox/Apps/Books` or your mounted WebDAV/FTP server)

### Books not appearing
- Enable "Track books without highlights" in MoonSync settings
- Enable "Sync books across devices" in Moon Reader's sync settings for full library discovery
- If using "Sync my shelf", make sure you've synced at least once from Moon Reader after enabling it
- For KOReader, verify the **KOReader Sync Path** points to the folder [syncest](https://github.com/titandrive/syncest) writes to, and that you've run syncest at least once since adding the book

### Progress not showing
- Progress requires a `.po` file for the book (Moon+ Reader) or a `progress.json` entry from syncest (KOReader)
- Open the book in your reader and let it sync

### Covers/descriptions not loading
- Check your internet connection (only needed if "Sync my shelf" is not enabled, or metadata isn't available from syncest)
- Some books (especially new releases) may not be in Google Books/Open Library
- Use "Fetch Book Cover" or "Fetch Book Metadata" to manually search for the correct edition

### Wrong book metadata
- Use "Fetch Book Metadata" command to search and select the correct book
- This sets `custom_metadata: true` to prevent future syncs from changing it

### Hardcover matching wrong book
- Use the "Update Hardcover Link" command to paste the correct Hardcover URL
- This saves the `hardcover_id` to your note so future syncs use the correct book

## AI Disclosure
This plugin was made with the assistance of Claude Code.

## License

MIT
