import {
	BookData,
	MoonReaderHighlight,
	MoonSyncSettings,
	getCalloutType,
	formatDuration,
	formatDate,
} from "../types";
import { escapeYaml, computeHighlightsHash } from "../utils";

/**
 * Generate a markdown note for a book with its highlights and reading progress
 */
export function generateBookNote(bookData: BookData, settings: MoonSyncSettings): string {
	const { book, highlights, statistics, progress, currentChapter, lastReadTimestamp, coverPath, fetchedDescription, publishedDate, publisher, pageCount, genres, series, isbn10, isbn13, language } = bookData;

	const lines: string[] = [];

	// Frontmatter
	lines.push("---");
	lines.push(`title: "${escapeYaml(book.title)}"`);
	if (book.author) {
		lines.push(`author: "${escapeYaml(book.author)}"`);
	}
	if (book.category) {
		const category = parseCategory(book.category);
		if (category) {
			lines.push(`category: "${escapeYaml(category)}"`);
		}
	}
	if (progress !== null) {
		lines.push(`progress: ${progress.toFixed(1)}%`);
	}
	if (currentChapter !== null) {
		lines.push(`current_chapter: ${currentChapter}`);
	}
	if (lastReadTimestamp !== null) {
		lines.push(`last_read: ${new Date(lastReadTimestamp).toISOString().split("T")[0]}`);
	}
	if (statistics?.usedTime) {
		lines.push(`reading_time: "${formatDuration(statistics.usedTime)}"`);
	}
	lines.push(`last_synced: ${new Date().toISOString().split("T")[0]}`);
	if (bookData.source === "koreader") {
		lines.push(`book_source: koreader`);
	} else {
		lines.push(`book_source: moonreader`);
		lines.push(`moon_reader_path: "${escapeYaml(book.filename)}"`);
	}
	lines.push(`highlights_count: ${highlights.length}`);
	lines.push(`highlights_hash: "${computeHighlightsHash(highlights)}"`);
	const notesCount = highlights.filter((h) => h.note && h.note.trim()).length;
	lines.push(`notes_count: ${notesCount}`);
	if (publishedDate) {
		lines.push(`published_date: "${escapeYaml(publishedDate)}"`);
	}
	if (publisher) {
		lines.push(`publisher: "${escapeYaml(publisher)}"`);
	}
	if (pageCount !== null) {
		lines.push(`page_count: ${pageCount}`);
	}
	if (genres && genres.length > 0) {
		// Format as YAML array
		lines.push(`genres:`);
		for (const genre of genres) {
			lines.push(`  - "${escapeYaml(genre)}"`);
		}
	}
	if (series) {
		lines.push(`series: "${escapeYaml(series)}"`);
	}
	if (isbn10) {
		lines.push(`isbn_10: "${isbn10}"`);
	}
	if (isbn13) {
		lines.push(`isbn_13: "${isbn13}"`);
	}
	if (language) {
		lines.push(`language: "${language}"`);
	}
	if (coverPath) {
		lines.push(`cover: "${coverPath}"`);
	}
	if (bookData.hardcoverId) {
		lines.push(`hardcover_id: ${bookData.hardcoverId}`);
	}
	if (bookData.hardcoverSlug) {
		lines.push(`hardcover_url: "https://hardcover.app/books/${bookData.hardcoverSlug}"`);
	}
	lines.push("---");

	// Title and author
	lines.push(`# ${book.title}`);
	if (book.author) {
		lines.push(`**Author:** ${book.author}`);
	}
	lines.push("");

	// Cover image (using Obsidian wikilink syntax with width constraint)
	if (coverPath) {
		lines.push(`![[${coverPath}|200]]`);
		lines.push("");
	}

	// Reading Progress section (always generate if data exists, use callout for CSS toggle)
	if (progress !== null || currentChapter !== null || lastReadTimestamp !== null) {
		lines.push("> [!moonsync-reading-progress]+ Reading progress");
		if (progress !== null) {
			lines.push(`> - **Progress:** ${progress.toFixed(1)}%`);
		}
		if (currentChapter !== null) {
			lines.push(`> - **Chapter:** ${currentChapter}`);
		}
		if (lastReadTimestamp !== null) {
			lines.push(`> - **Last read:** ${formatDate(lastReadTimestamp)}`);
		}
		lines.push("");
	}

	// Description section - prefer fetched description over Moon Reader's
	// Always generate if data exists, use callout for CSS toggle
	const description = fetchedDescription || book.description;
	if (description && description.trim().length > 0) {
		lines.push("> [!moonsync-description]+ Description");
		// Split description into lines and prefix each with >
		const descLines = description.trim().split("\n");
		for (const line of descLines) {
			lines.push(`> ${line}`);
		}
		lines.push("");
	}

	// Highlights section
	if (highlights.length > 0) {
		lines.push(bookData.source === "koreader" ? "## KOReader highlights" : "## Moon Reader highlights");
		lines.push("");

		const reverse = settings.highlightSort.endsWith("-reverse");
		const sortByDate = settings.highlightSort.startsWith("date");
		const sorted = [...highlights].sort((a, b) => {
			const cmp = sortByDate
				? a.timestamp - b.timestamp
				: a.chapter - b.chapter || a.position - b.position;
			return reverse ? -cmp : cmp;
		});

		for (const highlight of sorted) {
			lines.push(formatHighlight(highlight, settings.showHighlightColors));
			lines.push("");
		}
	}

	// My Notes section - preserved across syncs
	lines.push("## My notes");
	lines.push("");
	lines.push("> [!moonsync-user-notes]+ Your notes");
	lines.push("> Add your thoughts, analysis, and notes here. This section is preserved across syncs.");
	lines.push("");

	return lines.join("\n");
}

/**
 * Format a single highlight as an Obsidian callout
 */
export function formatHighlight(highlight: MoonReaderHighlight, useColors: boolean): string {
	const calloutType = useColors ? getCalloutType(highlight.highlightColor) : "quote";
	const dateStr = highlight.timestamp ? formatDate(highlight.timestamp) : "";
	const chapterStr = highlight.chapter > 0 ? `Chapter ${highlight.chapter}` : "";

	// Build the header
	const headerParts = [chapterStr, dateStr].filter((p) => p);
	const header = headerParts.length > 0 ? headerParts.join(" • ") : "";

	const lines: string[] = [];

	// Callout opening with optional header
	if (header) {
		lines.push(`> [!${calloutType}] ${header}`);
	} else {
		lines.push(`> [!${calloutType}]`);
	}

	// Highlight text
	if (highlight.originalText) {
		const text = highlight.originalText.trim();
		// Split into lines and prefix each with >
		const textLines = text.split("\n");
		for (const line of textLines) {
			lines.push(`> ${line}`);
		}
	}

	// User note (if present)
	if (highlight.note && highlight.note.trim()) {
		lines.push(">");
		lines.push(`> ---`);
		lines.push(`> **Note:** ${highlight.note.trim()}`);
	}

	return lines.join("\n");
}

/**
 * Parse Moon Reader category field to extract primary category
 */
function parseCategory(categoryField: string): string {
	// Format is often: "<Series Name>\n#order#\nCategory1\nCategory2\n..."
	const lines = categoryField
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith("<") && !l.startsWith("#"));

	return lines[0] || "";
}

/**
 * Generate a safe filename from book title
 * Case-insensitive to allow matching between manual notes and Moon+ Reader books
 */
export function generateFilename(title: string): string {
	return title
		.replace(/[<>:"/\\|?*]/g, "") // Remove invalid filename characters
		.replace(/\s+/g, " ") // Normalize whitespace
		.trim()
		.substring(0, 100); // Limit length
}

/**
 * Generate the index note with summary stats and links to all books
 */
export function generateIndexNote(
	books: BookData[],
	settings: MoonSyncSettings,
	readestBooks?: BookData[]
): string {
	const allBooks = readestBooks ? [...books, ...readestBooks] : books;
	const hasBothSources = !!(readestBooks && readestBooks.length > 0 && books.length > 0);

	// Deduplicated view for stats and collage — one entry per title across both sources
	const dedupedBooks = allBooks.reduce((acc, b) => {
		const key = b.book.title.toLowerCase();
		const existing = acc.get(key);
		if (!existing) {
			acc.set(key, b);
		} else if (!existing.coverPath && b.coverPath) {
			acc.set(key, b); // prefer entry with a cover
		}
		return acc;
	}, new Map<string, BookData>());
	const uniqueBooks = [...dedupedBooks.values()];
	const lines: string[] = [];

	// Header
	lines.push(`# ${settings.indexNoteTitle}`);
	lines.push("");

	// Cover collage — deduplicated so books in both sources appear only once
	if (settings.showCoverCollage) {
		const booksWithCovers = uniqueBooks.filter((b) => b.coverPath);
		if (booksWithCovers.length > 0) {
			let sortedCovers: BookData[];
			if (settings.coverCollageSort === "recent") {
				sortedCovers = [...booksWithCovers].sort((a, b) => {
					const aTime = a.lastReadTimestamp || 0;
					const bTime = b.lastReadTimestamp || 0;
					if (bTime !== aTime) return bTime - aTime;
					return a.book.title.toLowerCase().localeCompare(b.book.title.toLowerCase());
				});
			} else {
				sortedCovers = [...booksWithCovers].sort((a, b) =>
					a.book.title.toLowerCase().localeCompare(b.book.title.toLowerCase())
				);
			}

			const coversToShow = settings.coverCollageLimit > 0
				? sortedCovers.slice(0, settings.coverCollageLimit)
				: sortedCovers;

			// coverPath is already resolved relative to the output folder by updateIndexNote
			const coverImgs = coversToShow.map(book => {
				const noteFilename = generateFilename(book.book.title);
				return `<a class="internal-link" href="${noteFilename}"><img src="${book.coverPath}" style="height: 120px; width: auto;"></a>`;
			}).join(" ");
			lines.push(coverImgs);
			lines.push("");
		}
	}

	// Stats across deduplicated books (count each title once even if in both sources)
	const totalBooks = uniqueBooks.length;
	const totalHighlights = allBooks.reduce((sum, b) => sum + b.highlights.length, 0);
	const totalNotes = allBooks.reduce(
		(sum, b) => sum + b.highlights.filter((h) => h.note && h.note.trim()).length,
		0
	);
	const booksWithProgress = allBooks.filter((b) => b.progress !== null);
	const avgProgress =
		booksWithProgress.length > 0
			? booksWithProgress.reduce((sum, b) => sum + (b.progress || 0), 0) / booksWithProgress.length
			: 0;

	lines.push("## Summary");
	lines.push(`- **Books:** ${totalBooks}`);
	if (hasBothSources) {
		lines.push(`  - Moon Reader: ${books.length}`);
		lines.push(`  - KOReader: ${readestBooks!.length}`);
	}
	lines.push(`- **Highlights:** ${totalHighlights}`);
	lines.push(`- **Notes:** ${totalNotes}`);
	if (booksWithProgress.length > 0) {
		lines.push(`- **Average progress:** ${avgProgress.toFixed(1)}%`);
	}
	lines.push("");

	if (hasBothSources) {
		appendBookSection(lines, "## Moon Reader", books);
		lines.push("");
		appendBookSection(lines, "## KOReader", readestBooks!);
	} else {
		appendBookSection(lines, "## Books", allBooks);
	}

	lines.push("");
	return lines.join("\n");
}

function appendBookSection(lines: string[], heading: string, books: BookData[]): void {
	lines.push(heading);

	const sorted = [...books].sort((a, b) =>
		a.book.title.toLowerCase().localeCompare(b.book.title.toLowerCase())
	);

	for (const bookData of sorted) {
		const rawFilename = bookData.book.filename;
		// Source books (MR/KOReader) always use generateFilename so the link matches the note filename.
		// User-created/scanned books use the actual filename on disk (rawFilename) since their
		// note name may differ from the title.
		const filename = bookData.source
			? generateFilename(bookData.book.title)
			: (rawFilename && !rawFilename.includes("/") ? rawFilename : generateFilename(bookData.book.title));
		const author = bookData.book.author ? ` by ${bookData.book.author}` : "";
		const progress = bookData.progress !== null ? ` (${bookData.progress.toFixed(0)}%)` : "";
		const highlightCount = bookData.highlights.length;
		const noteCount = bookData.highlights.filter((h) => h.note && h.note.trim()).length;

		const statsText = noteCount > 0
			? `${highlightCount} highlights, ${noteCount} ${noteCount === 1 ? "note" : "notes"}`
			: `${highlightCount} highlights`;

		lines.push(`- [[${filename}|${bookData.book.title}]]${author}${progress} — ${statsText}`);
	}
}

export function generateBaseFile(settings: MoonSyncSettings): string {
	// The book browser: cover cards with tab views, and a table. Each view keeps its own icon.
	// inFolder also matches the MoonReader/, KOReader/ and Manual Notes/ subfolders.
	const filters = [
		"filters:",
		"  and:",
		`    - file.inFolder(${JSON.stringify(settings.outputFolder)})`,
		'    - file.ext == "md"',
		`    - file.name != ${JSON.stringify(settings.indexNoteTitle)}`,
	].join("\n");
	return `${filters}\n${BROWSER_BASE}`;
}

const BROWSER_BASE = `formulas:
  pct: if(progress, number(progress.toString().replace("%", "")), null)
  status: if(reading_status == "finished" || formula.pct >= 99.5, "Finished", if(reading_status == "reading" || formula.pct > 0, "Reading", "Not started"))
  details: if(author, author, "") + if(author && formula.pct != null, " · ", "") + if(formula.pct != null, formula.pct.round() + "%", "")
  year_read: if(last_read && formula.status == "Finished", date(last_read).year, null)
  source: if(manual_note == true, "Manual", if(book_source == "koreader", "KOReader", "Moon Reader"))
properties:
  file.name:
    displayName: Title
  note.author:
    displayName: Author
  note.genres:
    displayName: Genres
  note.series:
    displayName: Series
  note.published_date:
    displayName: Published
  note.page_count:
    displayName: Pages
  note.highlights_count:
    displayName: Highlights
  note.notes_count:
    displayName: Notes
  note.last_read:
    displayName: Last read
  note.publisher:
    displayName: Publisher
  note.language:
    displayName: Language
  formula.pct:
    displayName: Progress %
  formula.status:
    displayName: Status
  formula.details:
    displayName: Details
  formula.year_read:
    displayName: Year read
  formula.source:
    displayName: Source
views:
  - type: cards
    name: All books
    order:
      - file.name
      - formula.details
    sort:
      - property: file.name
        direction: ASC
    icon: library
    image: note.cover
    imageFit: cover
    imageAspectRatio: 1.5
    cardSize: 160
  - type: cards
    name: Reading
    filters:
      and:
        - formula.status == "Reading"
    order:
      - file.name
      - formula.details
    sort:
      - property: last_read
        direction: DESC
    icon: book-open
    image: note.cover
    imageFit: cover
    imageAspectRatio: 1.5
    cardSize: 160
  - type: cards
    name: Finished
    filters:
      and:
        - formula.status == "Finished"
    groupBy:
      property: formula.year_read
      direction: DESC
    order:
      - file.name
      - formula.details
    sort:
      - property: last_read
        direction: DESC
    icon: book-check
    image: note.cover
    imageFit: cover
    imageAspectRatio: 1.5
    cardSize: 160
  - type: cards
    name: By author
    groupBy:
      property: note.author
      direction: ASC
    order:
      - file.name
      - formula.details
    sort:
      - property: published_date
        direction: ASC
    icon: user
    image: note.cover
    imageFit: cover
    imageAspectRatio: 1.5
    cardSize: 160
  - type: cards
    name: Most highlighted
    filters:
      and:
        - highlights_count > 0
    order:
      - file.name
      - formula.details
      - highlights_count
    sort:
      - property: highlights_count
        direction: DESC
    icon: highlighter
    image: note.cover
    imageFit: cover
    imageAspectRatio: 1.5
    cardSize: 160
  - type: table
    name: Table
    order:
      - file.name
      - author
      - formula.status
      - formula.pct
      - highlights_count
      - last_read
      - series
      - genres
      - page_count
      - published_date
      - formula.source
    sort:
      - property: file.name
        direction: ASC
    icon: table
    columnSize:
      file.name: 300
  - type: moonsync-insights
    name: Insights
    icon: chart-bar
`;
