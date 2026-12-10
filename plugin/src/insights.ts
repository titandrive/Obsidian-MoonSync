// The Insights view: a Bases view type that summarizes the books the base shows (so its filters and search narrow
// it too). Modelled on CooklangPro's recipe Insights: sections of number tiles and cards with bar lists. Reads each
// book's properties from its front matter. A book with notes in several places (Moon Reader, KOReader, a manual
// note) counts once, as its furthest-read copy.

import { App, BasesView, Menu, QueryController, TFile, normalizePath, setIcon } from "obsidian";

export const INSIGHTS_VIEW = "moonsync-insights";

type Frontmatter = Record<string, unknown>;
type Status = "Reading" | "Finished" | "Paused" | "Abandoned" | "Want to read" | "No status";
interface Book {
	file: TFile;
	fm: Frontmatter;
	title: string;
	author: string;
	pct: number | null;
	status: Status;
	lastRead: number | null;
	pages: number | null;
	highlights: number;
	genres: string[];
	series: string;
	published: number | null;
}
/** A bar. Clicking it runs `pick`, or else lists `files` to open one. */
interface Row { label: string; value: number; text: string; files?: TFile[]; pick?: () => void }

/** What a click in the view can do: open a book, or switch to another view of the base. */
export interface InsightActions {
	open(file: TFile): void;
	view(name: string): void;
}

const num = (v: unknown): number | null => {
	const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(/%\s*$/, "")) : NaN;
	return Number.isFinite(n) ? n : null;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const thousands = (n: number) => Math.round(n).toLocaleString();
const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
const list = (v: unknown): string[] =>
	(Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((x) => text(x)).filter(Boolean);
const time = (v: unknown): number | null => {
	const t = v ? Date.parse(text(v)) : NaN;
	return Number.isFinite(t) ? t : null;
};
const year = (v: unknown): number | null => {
	const m = /\b(\d{4})\b/.exec(text(v));
	return m ? Number(m[1]) : null;
};

/** Same rule as the base's status formula: the reading status pulled from Hardcover (see status.ts). */
const STATUS_BY_HARDCOVER: Record<string, Status> = {
	"reading": "Reading",
	"read": "Finished",
	"paused": "Paused",
	"abandoned": "Abandoned",
	"want-to-read": "Want to read",
};
function statusOf(fm: Frontmatter): Status {
	return STATUS_BY_HARDCOVER[text(fm.hardcover_status).toLowerCase()] ?? "No status";
}

/** Books grouped by each value `keys` gives them, biggest group first, with each group's books. */
function ranked(books: Book[], keys: (b: Book) => string[], limit: number): Row[] {
	const groups = new Map<string, TFile[]>();
	for (const b of books) for (const k of new Set(keys(b))) if (k) groups.set(k, [...(groups.get(k) ?? []), b.file]);
	return [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, limit)
		.map(([label, files]) => ({ label, value: files.length, text: String(files.length), files }));
}

export class BookInsightsView extends BasesView {
	type = INSIGHTS_VIEW;

	constructor(controller: QueryController, private el: HTMLElement, private actions: InsightActions) {
		super(controller);
		el.addClass("moonsync-insights-host");
	}

	onDataUpdated(): void {
		this.render(this.collect());
	}

	private collect(): Book[] {
		const byKey = new Map<string, Book>();
		for (const entry of this.data.data) {
			const file = entry.file;
			if (!(file instanceof TFile) || file.extension !== "md") continue;
			const fm = (this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}) as Frontmatter;
			const pct = num(fm.progress);
			const book: Book = {
				file, fm, pct,
				title: text(fm.title) || file.basename,
				author: text(fm.author),
				status: statusOf(fm),
				lastRead: time(fm.last_read),
				pages: num(fm.page_count),
				highlights: num(fm.highlights_count) ?? 0,
				genres: list(fm.genres),
				series: text(fm.series),
				published: year(fm.published_date),
			};
			const key = `${book.title}|${book.author}`.toLowerCase().replace(/[^a-z0-9|]+/g, "");
			const had = byKey.get(key);
			// Keep the copy read furthest (then the one read last); highlights add up across copies.
			if (!had) byKey.set(key, book);
			else {
				const better = (book.pct ?? -1) > (had.pct ?? -1) || ((book.pct ?? -1) === (had.pct ?? -1) && (book.lastRead ?? 0) > (had.lastRead ?? 0));
				const keep = better ? book : had;
				keep.highlights = Math.max(book.highlights, had.highlights);
				if (keep.status === "No status") keep.status = (better ? had : book).status;
				keep.genres = keep.genres.length ? keep.genres : (better ? had : book).genres;
				keep.pages = keep.pages ?? (better ? had : book).pages;
				byKey.set(key, keep);
			}
		}
		return [...byKey.values()];
	}

	private render(books: Book[]): void {
		const el = this.el;
		el.empty();
		const root = el.createDiv({ cls: "moonsync-insights" });
		if (!books.length) {
			root.createDiv({ cls: "moonsync-insights-empty", text: "No books match this view's search or filters." });
			return;
		}

		const section = (title: string) => {
			const sec = root.createDiv({ cls: "moonsync-insights-section" });
			sec.createDiv({ cls: "moonsync-insights-section-title", text: title });
			let tiles: HTMLElement | null = null, grid: HTMLElement | null = null;
			return {
				el: sec,
				tile(label: string, value: string, hint?: string, onClick?: () => void): HTMLElement {
					tiles ??= sec.createDiv({ cls: "moonsync-insights-tiles" });
					const t = tiles.createDiv({ cls: "moonsync-insights-tile" });
					t.createDiv({ cls: "moonsync-insights-tile-value", text: value });
					t.createDiv({ cls: "moonsync-insights-tile-label", text: label });
					if (hint) t.createDiv({ cls: "moonsync-insights-tile-hint", text: hint });
					if (onClick) {
						t.addClass("is-clickable");
						t.setAttr("role", "button");
						t.setAttr("tabindex", "0");
						t.addEventListener("click", onClick);
						t.addEventListener("keydown", (e) => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault();
								onClick();
							}
						});
					}
					return t;
				},
				card(title: string, note?: string, icon?: string): HTMLElement {
					grid ??= sec.createDiv({ cls: "moonsync-insights-grid" });
					const c = grid.createDiv({ cls: "moonsync-insights-card" });
					const head = c.createDiv({ cls: "moonsync-insights-card-head" });
					const t = head.createDiv({ cls: "moonsync-insights-card-title" });
					if (icon) setIcon(t.createSpan({ cls: "moonsync-insights-icon" }), icon);
					t.createSpan({ text: title });
					if (note) head.createDiv({ cls: "moonsync-insights-card-note", text: note });
					return c;
				},
			};
		};

		const finished = books.filter((b) => b.status === "Finished");
		const reading = books.filter((b) => b.status === "Reading");
		const highlights = books.reduce((s, b) => s + b.highlights, 0);
		const highlighted = books.filter((b) => b.highlights > 0);
		const authors = new Set(books.map((b) => b.author).filter(Boolean));
		// Pages read: each book's page count times how far into it you are (all of it once finished).
		const pagesRead = books.reduce((s, b) => s + (b.pages ? b.pages * (b.status === "Finished" ? 1 : (b.pct ?? 0) / 100) : 0), 0);
		const thisYear = new Date().getFullYear();
		const finishedThisYear = finished.filter((b) => b.lastRead !== null && new Date(b.lastRead).getFullYear() === thisYear);

		// Overview
		const overview = section("Overview");
		overview.tile("Books", String(books.length), `by ${plural(authors.size, "author")}`, () => this.actions.view("All books"));
		overview.tile("Finished", String(finished.length), `${finishedThisYear.length} in ${thisYear}`, () => this.actions.view("Finished"));
		overview.tile("Reading", String(reading.length), undefined, () => this.actions.view("Reading"));
		const abandoned = books.filter((b) => b.status === "Abandoned");
		if (abandoned.length) overview.tile("Abandoned", String(abandoned.length), undefined, () => this.actions.view("Abandoned"));
		overview.tile("Highlights", thousands(highlights), `in ${plural(highlighted.length, "book")}`, () => this.actions.view("Most highlighted"));
		if (pagesRead > 0) overview.tile("Pages read", thousands(pagesRead), "from progress and page counts");

		// Currently reading: the five read most recently, with their covers, across the whole width.
		const latest = [...reading].sort((a, b) => (b.lastRead ?? 0) - (a.lastRead ?? 0)).slice(0, 5);
		if (latest.length) {
			const card = overview.card("Currently reading", undefined, "book-open");
			card.addClass("is-wide");
			const more = card.querySelector<HTMLElement>(".moonsync-insights-card-head")!
				.createEl("a", { cls: "moonsync-insights-link moonsync-insights-more", text: "All reading", attr: { href: "#" } });
			more.addEventListener("click", (e) => {
				e.preventDefault();
				this.actions.view("Reading");
			});
			const row = card.createDiv({ cls: "moonsync-insights-covers" });
			for (const b of latest) {
				const item = row.createEl("a", { cls: "moonsync-insights-cover-item", attr: { href: "#", "aria-label": b.title } });
				const pic = item.createDiv({ cls: "moonsync-insights-cover" });
				const url = coverUrl(this.app, b);
				if (url) pic.createEl("img", { attr: { src: url, alt: "", loading: "lazy" } });
				else setIcon(pic, "book");
				item.createDiv({ cls: "moonsync-insights-cover-name", text: b.title });
				const bar = item.createDiv({ cls: "moonsync-insights-progress" });
				bar.createDiv({ cls: "moonsync-insights-progress-fill" }).style.width = `${Math.min(100, Math.max(2, b.pct ?? 0))}%`;
				item.createDiv({ cls: "moonsync-insights-muted", text: b.pct !== null ? `${Math.round(b.pct)}%` : "" });
				item.addEventListener("click", (e) => {
					e.preventDefault();
					this.actions.open(b.file);
				});
			}
		}

		// Reading
		const readingSec = section("Reading");
		const status: Row[] = (["Reading", "Finished", "Paused", "Abandoned", "Want to read", "No status"] as Status[]).map((s) => {
			const files = books.filter((b) => b.status === s).map((b) => b.file);
			return { label: s, value: files.length, text: String(files.length), files };
		}).filter((r) => r.value > 0);
		this.bars(readingSec.card("Status", "From Hardcover"), status);
		const years = ranked(finished.filter((b) => b.lastRead !== null), (b) => [String(new Date(b.lastRead!).getFullYear())], 50)
			.sort((a, b) => Number(b.label) - Number(a.label));
		if (years.length) this.bars(readingSec.card("Finished per year", "By last read date"), years);
		const recent = [...finished].filter((b) => b.lastRead !== null).sort((a, b) => b.lastRead! - a.lastRead!).slice(0, 6);
		if (recent.length) {
			const date = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
			bookList(readingSec.card("Recently finished"), recent.map((b) => ({ file: b.file, title: b.title, text: date(b.lastRead!) })), this.actions.open);
		}

		// Library
		const library = section("Library");
		const topAuthors = ranked(books, (b) => [b.author], 10);
		if (topAuthors.length) this.bars(library.card("Top authors"), topAuthors);
		const topGenres = ranked(books, (b) => b.genres, 10);
		if (topGenres.length) this.bars(library.card("Top genres"), topGenres);
		const series = ranked(books, (b) => [b.series], 8).filter((r) => r.value > 1);
		if (series.length) this.bars(library.card("Series", "With more than one book"), series);
		const decades = ranked(books.filter((b) => b.published !== null), (b) => [`${Math.floor(b.published! / 10) * 10}s`], 20)
			.sort((a, b) => a.label.localeCompare(b.label));
		if (decades.length > 1) this.bars(library.card("Published", "By decade"), decades);
		const longest = books.filter((b) => b.pages).sort((a, b) => b.pages! - a.pages!).slice(0, 6);
		if (longest.length) bookList(library.card("Longest"), longest.map((b) => ({ file: b.file, title: b.title, text: `${thousands(b.pages!)} pages` })), this.actions.open);

		// Highlights
		const hl = section("Highlights");
		const most = [...highlighted].sort((a, b) => b.highlights - a.highlights || a.title.localeCompare(b.title)).slice(0, 8);
		if (most.length) bookList(hl.card("Most highlighted"), most.map((b) => ({ file: b.file, title: b.title, text: plural(b.highlights, "highlight") })), this.actions.open);
		const byAuthor = new Map<string, { n: number; files: TFile[] }>();
		for (const b of highlighted) {
			if (!b.author) continue;
			const g = byAuthor.get(b.author) ?? { n: 0, files: [] };
			g.n += b.highlights;
			g.files.push(b.file);
			byAuthor.set(b.author, g);
		}
		const authorRows = [...byAuthor].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).slice(0, 8)
			.map(([label, g]) => ({ label, value: g.n, text: String(g.n), files: g.files }));
		if (authorRows.length) this.bars(hl.card("Highlights by author"), authorRows);

		for (const s of [overview, readingSec, library, hl]) {
			if (!s.el.querySelector(".moonsync-insights-tile, .moonsync-insights-card")) s.el.remove();
		}
	}

	/** Bars that can be clicked: a row's `pick`, or else a menu of the row's books to open one. */
	private bars(el: HTMLElement, rows: Row[]): void {
		barList(el, rows, (row, evt) => {
			if (row.pick) return row.pick();
			const files = row.files ?? [];
			if (files.length === 1) return this.actions.open(files[0]);
			const menu = new Menu();
			for (const f of [...files].sort((a, b) => a.basename.localeCompare(b.basename))) {
				menu.addItem((item) => item.setTitle(f.basename).setIcon("book").onClick(() => this.actions.open(f)));
			}
			menu.showAtMouseEvent(evt);
		});
	}
}

/** The book's cover, ready for an img: its `cover` property, as a link or a path beside the note. */
function coverUrl(app: App, b: Book): string | null {
	const cover = text(b.fm.cover).replace(/^!?\[\[|\]\]$/g, "");
	if (!cover) return null;
	if (/^https?:\/\//.test(cover)) return cover;
	const file = app.metadataCache.getFirstLinkpathDest(cover, b.file.path)
		?? app.vault.getAbstractFileByPath(normalizePath(`${b.file.parent?.path ?? ""}/${cover}`));
	return file instanceof TFile ? app.vault.getResourcePath(file) : null;
}

/** Labelled horizontal bars; the largest value fills the track. Rows with books behind them are clickable. */
function barList(el: HTMLElement, rows: Row[], onClick: (row: Row, evt: MouseEvent) => void): void {
	const top = Math.max(1, ...rows.map((r) => r.value));
	const wrap = el.createDiv({ cls: "moonsync-insights-bars" });
	for (const r of rows) {
		const clickable = !!r.pick || !!r.files?.length;
		const row = wrap.createDiv({ cls: "moonsync-insights-bar-row" + (clickable ? " is-clickable" : "") });
		row.createDiv({ cls: "moonsync-insights-bar-label", text: r.label });
		row.createDiv({ cls: "moonsync-insights-bar-track" }).createDiv({ cls: "moonsync-insights-bar-fill" }).style.width = `${Math.max(2, (100 * r.value) / top)}%`;
		row.createDiv({ cls: "moonsync-insights-bar-value", text: r.text });
		if (clickable) for (const cell of Array.from(row.children) as HTMLElement[]) cell.addEventListener("click", (e) => onClick(r, e));
	}
}

/** A list of books, each title opening the book's note, with a short note on the right. */
function bookList(el: HTMLElement, rows: Array<{ file: TFile; title: string; text: string }>, open: (file: TFile) => void): void {
	const wrap = el.createDiv({ cls: "moonsync-insights-list" });
	for (const r of rows) {
		const row = wrap.createDiv({ cls: "moonsync-insights-list-row" });
		const link = row.createEl("a", { cls: "moonsync-insights-link", text: r.title, attr: { href: "#" } });
		link.addEventListener("click", (e) => {
			e.preventDefault();
			open(r.file);
		});
		row.createSpan({ cls: "moonsync-insights-muted", text: r.text });
	}
}
