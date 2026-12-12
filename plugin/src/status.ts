// Reading status comes from Hardcover, not from progress: you mark a book read, paused or abandoned there, and
// MoonSync copies that into each linked note's hardcover_status. The book browser's views and Insights go by it.
// Hardcover can't tell MoonSync about a change, so it's pulled on every sync, when the book browser opens, and
// with the "Refresh Hardcover status" command.
//
// The same pull writes hardcover_pages: the book's printed page count on Hardcover. A note's page_count comes from
// KOReader (pages on your screen, which grow with the font size) or Google Books / Open Library (sometimes another
// edition or a collection), so the Book Browser and Insights go by hardcover_pages when there is one. Notes not linked
// to Hardcover get it too when their title (and author) match a book in your Hardcover library, and their
// hardcover_status with it, so a book you marked read on Hardcover counts as read here. Your rating comes along as
// hardcover_rating.

import { App, TFile, normalizePath } from "obsidian";
import { HARDCOVER_STATUS_NAMES, HardcoverLibraryBook, fetchHardcoverLibrary } from "./hardcover";
import { MoonSyncSettings } from "./types";

/** Updates hardcover_status (linked notes) and hardcover_pages (linked or matched) under the books folder; returns how
 * many notes changed. */
export async function pullHardcoverStatuses(app: App, settings: MoonSyncSettings): Promise<number> {
	if (!settings.hardcoverEnabled || !settings.hardcoverToken) return 0;
	const library = await fetchHardcoverLibrary(settings.hardcoverToken);
	// An empty library is far more likely a failed or odd response than a real one: never clear every status over it.
	if (!library.length) return 0;
	const byId = new Map(library.map((b) => [b.bookId, b]));
	const byTitle = new Map<string, HardcoverLibraryBook[]>();
	for (const b of library) {
		const k = normalizeTitle(b.title);
		if (k) byTitle.set(k, [...(byTitle.get(k) ?? []), b]);
	}
	const root = normalizePath(settings.outputFolder) + "/";
	let changed = 0;
	for (const file of app.vault.getMarkdownFiles()) {
		if (!file.path.startsWith(root)) continue;
		// Read the file, not the metadata cache: notes written moments ago in this sync may not be cached yet.
		const text = await app.vault.read(file);
		const fm = /^---\n([\s\S]*?)\n---/.exec(text)?.[1];
		if (!fm || /^vocabulary:\s*true\s*$/m.test(fm)) continue;
		const id = Number(/^hardcover_id:\s*"?(\d+)"?\s*$/m.exec(fm)?.[1]);
		const linked = Number.isFinite(id);
		const book = linked ? byId.get(id) : match(byTitle, field(fm, "title") ?? file.basename, field(fm, "author"));
		const want: Record<string, string | null> = {};
		// Linked notes follow their book's status, cleared when it leaves your library. A note matched by title (your
		// manual notes have no hardcover_id) takes its status only while it matches; it isn't linked, so nothing of
		// its own is ever pushed to Hardcover.
		if (linked) want.hardcover_status = HARDCOVER_STATUS_NAMES[byId.get(id)?.statusId ?? -1] ?? null;
		else if (book) want.hardcover_status = HARDCOVER_STATUS_NAMES[book.statusId ?? -1] ?? null;
		// Keep the last page count Hardcover gave if it has none now; never invent one.
		if (book?.pages) want.hardcover_pages = String(book.pages);
		// Your rating on Hardcover (half stars too); removed when you clear it there. The Book Browser shows it.
		if (linked || book) want.hardcover_rating = book?.rating ? String(book.rating) : null;
		const updates = Object.entries(want).filter(([k, v]) => (field(fm, k) ?? null) !== v);
		if (!updates.length) continue;
		await setFields(app, file, Object.fromEntries(updates));
		changed++;
	}
	return changed;
}

/** A front matter value, unquoted. */
function field(fm: string, key: string): string | undefined {
	const v = new RegExp(`^${key}:\\s*(.*)$`, "m").exec(fm)?.[1]?.trim();
	return v === undefined ? undefined : v.replace(/^"(.*)"$/, "$1").replace(/\\(["\\])/g, "$1");
}

function normalizeTitle(t: string): string {
	return t.toLowerCase().split(/[:(]/)[0].trim().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9]/g, "");
}

const lastName = (a: string) => a.toLowerCase().replace(/[^a-z\s]/g, " ").trim().split(/\s+/).pop() ?? "";

/** The library book with this title: the only one, or the one by this author. */
function match(byTitle: Map<string, HardcoverLibraryBook[]>, title: string, author: string | undefined): HardcoverLibraryBook | undefined {
	const found = byTitle.get(normalizeTitle(title)) ?? [];
	const last = author ? lastName(author) : "";
	const byAuthor = last ? found.filter((b) => b.authors.some((a) => lastName(a) === last)) : [];
	if (byAuthor.length === 1) return byAuthor[0];
	return found.length === 1 && !(last && found[0].authors.length && !byAuthor.length) ? found[0] : undefined;
}

/** Sets (or, for null, removes) front matter fields, written as quoted strings except numbers. */
async function setFields(app: App, file: TFile, fields: Record<string, string | null>): Promise<void> {
	await app.vault.process(file, (text) => {
		const m = /^---\n([\s\S]*?)\n---/.exec(text);
		if (!m) return text;
		let fm = m[1];
		for (const [key, value] of Object.entries(fields)) {
			fm = fm.replace(new RegExp(`^${key}:.*\\n?`, "gm"), "").replace(/\n+$/, "");
			if (value !== null) fm += `\n${key}: ${/^\d+(\.\d+)?$/.test(value) ? value : `"${value}"`}`;
		}
		return `---\n${fm}\n---` + text.slice(m[0].length);
	});
}
