import {
	BookData,
	MoonReaderHighlight,
	MoonSyncSettings,
	getCalloutType,
	formatDuration,
	formatDate,
} from "../types";
import { escapeYaml, computeHighlightsHash } from "../utils";
import { normalizePath } from "obsidian";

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

export function generateBaseFile(settings: MoonSyncSettings): string {
	// The book browser: cover cards with tab views, and a table. Each view keeps its own icon.
	// inFolder also matches the MoonReader/, KOReader/ and Manual Notes/ subfolders.
	const filters = [
		"filters:",
		"  and:",
		`    - file.inFolder(${JSON.stringify(settings.outputFolder)})`,
		'    - file.ext == "md"',
	].join("\n");
	return `${filters}\n${withWordsTab(BROWSER_BASE, getVocabularyPath(settings))}`;
}

/**
 * The rating filter the MoonSync Book Browser puts on the All books and Finished views from its Filter menu: one rule on
 * hardcover_rating ("4 stars and up", "5 stars", "Not rated"). MoonSync owns the rest of the base and rewrites it
 * when it's out of date; this rule is carried over, so a filter you picked stays until you clear it.
 */
/** The tabs the rating filter narrows. */
export const RATING_VIEWS = ["All books", "Finished"];
const RATING_RULE = /^        - '(hardcover_rating (?:>=|==) [0-5](?:\.5)?|!hardcover_rating)'\n/m;

/** The rating rule in a Book Browser base, if one is set. */
export function ratingFilter(base: string): string | null {
	return RATING_RULE.exec(base)?.[1] ?? null;
}

/** The base with All books filtered by `rule` (or by nothing, for null). */
export function withRatingFilter(base: string, rule: string | null): string {
	let out = base.replace(new RegExp(RATING_RULE.source, "gm"), "");
	if (!rule) return out;
	for (const name of RATING_VIEWS) {
		const view = out.indexOf(`    name: ${name}\n`);
		if (view < 0) continue;
		const and = out.indexOf("      and:\n", view);
		const next = out.indexOf("\n  - type:", view);
		if (and < 0 || (next >= 0 && and > next)) continue;
		const at = and + "      and:\n".length;
		out = `${out.slice(0, at)}        - '${rule}'\n${out.slice(at)}`;
	}
	return out;
}

/** Where word notes from KOReader's Vocabulary builder go: with the KOReader book notes, since they're KOReader's. */
export function getVocabularyPath(settings: MoonSyncSettings): string {
	return normalizePath(`${settings.outputFolder}/KOReader/Vocabulary`);
}

/**
 * Words from KOReader's Vocabulary builder live in <books folder>/KOReader/Vocabulary (see vocabulary.ts). Every book view
 * leaves that folder out, and a Words tab before Insights lists only it.
 */
function withWordsTab(base: string, vocabFolder: string): string {
	const notWords = `        - '!file.inFolder(${JSON.stringify(vocabFolder)})'`;
	const [head, rest] = base.split("\nviews:\n");
	const views = rest.split(/\n(?=  - type: )/).map((view) => {
		if (!view.trim()) return view;
		if (view.includes("\n    filters:\n      and:\n")) return view.replace("\n    filters:\n      and:\n", `\n    filters:\n      and:\n${notWords}\n`);
		return view.replace(/(\n    name: [^\n]*)/, `$1\n    filters:\n      and:\n${notWords}`);
	});
	// Drawn by the MoonSync Book Browser plugin: a card per word (definition, the sentence it came from, the book).
	const words = [
		"  - type: moonsync-words",
		"    name: Words",
		"    filters:",
		"      and:",
		`        - file.inFolder(${JSON.stringify(vocabFolder)})`,
		"    sort:",
		"      - property: added",
		"        direction: DESC",
		"    icon: book-a",
	].join("\n");
	const insights = views.findIndex((v) => v.includes("type: moonsync-insights"));
	views.splice(insights < 0 ? views.length : insights, 0, words);
	const props = [
		"  note.definition:",
		"    displayName: Definition",
		"  note.part_of_speech:",
		"    displayName: Part of speech",
		"  note.context:",
		"    displayName: Context",
		"  note.book:",
		"    displayName: Book",
		"  note.added:",
		"    displayName: Added",
		"  note.reviews:",
		"    displayName: Reviews",
	].join("\n");
	return `${head}\n${props}\nviews:\n${views.join("\n")}`;
}

const BROWSER_BASE = `formulas:
  pct: if(progress, number(progress.toString().replace("%", "")), null)
  pages: if(hardcover_pages, hardcover_pages, page_count)
  status: if(hardcover_status == "reading", "Reading", if(hardcover_status == "read", "Finished", if(hardcover_status == "abandoned", "Abandoned", if(hardcover_status == "paused", "Paused", if(hardcover_status == "want-to-read", "Want to read", "No status")))))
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
  formula.pages:
    displayName: Pages
  note.hardcover_rating:
    displayName: Rating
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
  - type: moonsync-quotes
    name: Quotes
    filters:
      and:
        - highlights_count > 0
    sort:
      - property: file.name
        direction: ASC
    icon: quote
  - type: table
    name: Table
    order:
      - file.name
      - author
      - formula.status
      - hardcover_rating
      - formula.pct
      - highlights_count
      - last_read
      - series
      - genres
      - formula.pages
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
