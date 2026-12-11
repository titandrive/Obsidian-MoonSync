// Words from KOReader's Vocabulary builder. Syncest uploads the list as vocab.json in the KOReader sync folder:
// each word with the book it came from and the sentence around it, but no definition. MoonSync looks each word up
// (Merriam-Webster with a key, the same source the Synonymous plugin uses; Free Dictionary without one) and writes
// a note per word to <books folder>/Vocabulary, which the Book Browser's Words tab lists.

import { App, TFile, TFolder, normalizePath, requestUrl } from "obsidian";
import { readFile, rename, writeFile } from "fs/promises";
import { join } from "path";
import { MoonSyncSettings } from "./types";
import { escapeYaml } from "./utils";
import { generateFilename, getVocabularyPath } from "./writer/markdown";

/** One entry of Syncest's vocab.json (KOReader's vocabulary_builder.sqlite3 rows). */
interface VocabWord {
	word?: string;
	title?: string | null;
	create_time?: number;
	review_time?: number | null;
	due_time?: number;
	review_count?: number;
	streak_count?: number;
	highlight?: string | null;
	prev_context?: string | null;
	next_context?: string | null;
	/** A tombstone: the word was deleted from the Vocabulary builder (syncest 1.2.17+). */
	deleted?: boolean;
}

interface Meaning {
	partOfSpeech: string;
	definitions: string[];
}

/** A dictionary entry, cached so each word is looked up once. `meanings` is empty when no dictionary knows it. */
interface Lookup {
	phonetic?: string;
	meanings: Meaning[];
	source?: string;
	url?: string;
}

type LookupCache = Record<string, Lookup>;

/** Dictionary lookups per sync, to stay well inside Merriam-Webster's free 1,000 a day. The rest wait for the next sync. */
const MAX_LOOKUPS = 150;

export { getVocabularyPath };

/** Word notes used to live in <books>/Vocabulary. Move them (and the definition cache) next to the KOReader notes,
 * through Obsidian so links to them follow. */
async function moveOldFolder(app: App, settings: MoonSyncSettings, folder: string): Promise<void> {
	const old = normalizePath(`${settings.outputFolder}/Vocabulary`);
	if (old === folder || !await app.vault.adapter.exists(old)) return;
	const parent = folder.slice(0, folder.lastIndexOf("/"));
	if (!await app.vault.adapter.exists(parent)) await app.vault.createFolder(parent);
	const oldFolder = app.vault.getAbstractFileByPath(old);
	if (!await app.vault.adapter.exists(folder) && oldFolder instanceof TFolder) {
		await app.fileManager.renameFile(oldFolder, folder);
		return;
	}
	// Both exist: move what isn't there yet, then drop the old folder if that emptied it.
	if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);
	const listing = await app.vault.adapter.list(old);
	for (const path of listing.files) {
		const target = normalizePath(`${folder}/${path.slice(old.length + 1)}`);
		if (await app.vault.adapter.exists(target)) continue;
		const file = app.vault.getAbstractFileByPath(path);
		if (file instanceof TFile) await app.fileManager.renameFile(file, target);
		else await app.vault.adapter.rename(path, target);
	}
	const left = await app.vault.adapter.list(old);
	if (!left.files.length && !left.folders.length) await app.vault.adapter.rmdir(old, false);
}

export interface VocabularyResult {
	created: number;
	updated: number;
	removed: number;
}

export async function syncVocabulary(app: App, settings: MoonSyncSettings): Promise<VocabularyResult> {
	const result: VocabularyResult = { created: 0, updated: 0, removed: 0 };
	if (!settings.koreaderEnabled || !settings.koreaderSyncPath || !settings.syncVocabulary) return result;

	let words: VocabWord[];
	try {
		const raw = JSON.parse(await readFile(join(settings.koreaderSyncPath, "vocab.json"), "utf-8")) as { words?: VocabWord[] };
		words = Array.isArray(raw?.words) ? raw.words : [];
	} catch {
		return result; // No vocab.json: Syncest hasn't pushed any words yet.
	}
	words = words.filter((w) => typeof w.word === "string" && w.word.trim());
	if (!words.length) return result;

	const folder = getVocabularyPath(settings);
	await moveOldFolder(app, settings, folder);
	if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);

	const cachePath = normalizePath(`${folder}/.moonsync-definitions.json`);
	let cache: LookupCache = {};
	try {
		cache = JSON.parse(await app.vault.adapter.read(cachePath)) as LookupCache;
	} catch { /* first run */ }
	let cacheChanged = false;
	let lookups = 0;
	const key = settings.dictionaryKey.trim() || await synonymousKey(app);
	const books = bookNotes(app, settings, folder);
	const byBook = new Map<string, BookWord[]>();
	const addToBook = (book: BookNote | null, w: BookWord) => {
		if (!book) return;
		const list = byBook.get(book.path) ?? [];
		list.push(w);
		byBook.set(book.path, list);
	};
	// Words marked learned in the Book Browser that are still in the Vocabulary builder: they get deleted there.
	const toForget: string[] = [];

	for (const entry of words) {
		const word = entry.word!.trim();
		const id = word.toLowerCase();
		const name = generateFilename(word) || id;
		const path = normalizePath(`${folder}/${name}.md`);
		// Deleted from the Vocabulary builder: its note goes to the trash (your notes on it can be restored from there),
		// unless you ever marked it learned, which is what deleted it: learned words keep their note, Undo included.
		if (entry.deleted) {
			const file = app.vault.getAbstractFileByPath(path);
			if (file instanceof TFile && !everLearned(await app.vault.adapter.read(path))) {
				await app.fileManager.trashFile(file);
				result.removed++;
			}
			continue;
		}
		if (!cache[id] && lookups < MAX_LOOKUPS) {
			lookups++;
			const found = await lookUp(id, key);
			if (found) {
				cache[id] = found;
				cacheChanged = true;
			}
		}
		const book = books.get(normalizeTitle(entry.title ?? "")) ?? null;
		const existing = await app.vault.adapter.exists(path) ? await app.vault.adapter.read(path) : null;
		const learned = existing !== null && isLearned(existing);
		if (learned) toForget.push(entry.word!);
		const first = cache[id]?.meanings[0];
		// Learned words leave the book's Vocabulary section (their note stays, under Learned in the Words tab).
		if (!learned) addToBook(book, { word, name, definition: first?.definitions[0] ?? "", partOfSpeech: first?.partOfSpeech ?? "", context: contextText(entry) });
		const content = wordNote(word, entry, cache[id], book?.basename ?? null, existing);
		if (existing === content) continue;
		if (existing === null) {
			await app.vault.create(path, content);
			result.created++;
		} else {
			await app.vault.adapter.write(path, content);
			result.updated++;
		}
	}
	if (cacheChanged) await app.vault.adapter.write(cachePath, JSON.stringify(cache));

	if (toForget.length) await forget(settings.koreaderSyncPath, toForget);
	await writeBookSections(app, settings, folder, byBook);
	return result;
}

/** Marked learned at some point: Undo in the Book Browser sets learned: false rather than removing it. */
function everLearned(content: string): boolean {
	return /^learned:/m.test(content.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "");
}

/** Marked learned in the Book Browser (learned: true in the word note's properties). */
function isLearned(content: string): boolean {
	return /^learned:\s*true\s*$/m.test(content.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "");
}

/**
 * Delete learned words from the Vocabulary builder: replace their entries in syncest's vocab.json with deletions
 * (the tombstones syncest 1.2.17 syncs), which each device applies on its next vocabulary pull. A learned word wins
 * whatever its dates say, so this runs every sync until vocab.json no longer has the word: if a device reviewed it
 * offline after you marked it learned, and its upload puts the word back, the next sync deletes it again.
 */
async function forget(syncPath: string, forgotten: string[]): Promise<void> {
	const file = join(syncPath, "vocab.json");
	try {
		const raw = JSON.parse(await readFile(file, "utf-8")) as { words?: VocabWord[] };
		if (!Array.isArray(raw?.words)) return;
		const gone = new Set(forgotten);
		const now = Math.floor(Date.now() / 1000);
		raw.words = raw.words.map((w) => (w.word && gone.has(w.word) && !w.deleted ? { word: w.word, deleted: true, deleted_time: now } : w));
		const tmp = `${file}.moonsync-${now}.tmp`;
		await writeFile(tmp, JSON.stringify(raw));
		await rename(tmp, file);
	} catch (e) {
		console.warn("MoonSync: couldn't mark learned words in vocab.json; trying again next sync", e);
	}
}

interface BookWord { word: string; name: string; definition: string; partOfSpeech: string; context: string }

const SECTION = "## Vocabulary";

/**
 * Each book note gets a "Vocabulary" section listing the words looked up while reading it, just before "My notes".
 * MoonSync owns the section: it's rewritten every sync (KOReader's note rewrite drops it, this puts it back), and
 * removed from books that no longer have words.
 */
async function writeBookSections(app: App, settings: MoonSyncSettings, folder: string, byBook: Map<string, BookWord[]>): Promise<void> {
	const root = normalizePath(settings.outputFolder) + "/";
	for (const file of app.vault.getMarkdownFiles()) {
		if (!file.path.startsWith(root) || file.path.startsWith(folder + "/")) continue;
		const words = byBook.get(file.path);
		const content = await app.vault.adapter.read(file.path);
		const has = content.includes(`\n${SECTION}\n`);
		if (!words && !has) continue;
		const next = withSection(content, words ? section(folder, words) : "");
		if (next !== content) await app.vault.adapter.write(file.path, next);
	}
}

/** Each word like its card in the Words tab: the word (linked to its note), part of speech, definition, and the
 * sentence it came from with the word in bold. */
function section(folder: string, words: BookWord[]): string {
	const lines = [SECTION, ""];
	for (const w of [...words].sort((a, b) => a.word.localeCompare(b.word))) {
		const pos = w.partOfSpeech ? ` *${w.partOfSpeech}*` : "";
		lines.push(`- **[[${folder}/${w.name}|${w.word}]]**${pos}${w.definition ? ` - ${w.definition}` : ""}`);
		if (w.context) lines.push(`    > ${w.context}`);
	}
	return lines.join("\n") + "\n";
}

/** The note with its Vocabulary section replaced by `block` (removed when empty), placed before "My notes". */
function withSection(content: string, block: string): string {
	let out = content.replace(new RegExp(`\\n${SECTION}\\n[\\s\\S]*?(?=\\n## |$)`), "");
	if (!block) return out;
	const mine = out.search(/\n## My [Nn]otes\n/);
	if (mine >= 0) return `${out.slice(0, mine)}\n${block}${out.slice(mine)}`;
	return `${out.replace(/\s*$/, "")}\n\n${block}`;
}

// ── Notes ──────────────────────────────────────────────────────────────────────────────────────────

function wordNote(word: string, entry: VocabWord, lookup: Lookup | undefined, bookNote: string | null, existing: string | null): string {
	const meanings = lookup?.meanings ?? [];
	const first = meanings[0];
	const context = contextText(entry);
	const title = (entry.title ?? "").trim();
	const date = (s?: number | null) => (s ? new Date(s * 1000).toISOString().split("T")[0] : null);

	const fm: string[] = ["---", `word: "${escapeYaml(word)}"`];
	if (lookup?.phonetic) fm.push(`phonetic: "${escapeYaml(lookup.phonetic)}"`);
	if (first) {
		fm.push(`definition: "${escapeYaml(first.definitions[0])}"`);
		if (first.partOfSpeech) fm.push(`part_of_speech: "${escapeYaml(first.partOfSpeech)}"`);
	}
	if (bookNote) fm.push(`book: "[[${escapeYaml(bookNote)}]]"`);
	else if (title) fm.push(`book: "${escapeYaml(title)}"`);
	if (context) fm.push(`context: "${escapeYaml(context.replace(/\*\*/g, ""))}"`);
	// The form the word had in the sentence ("shivareed" for "shivaree"), to mark it there.
	const form = (entry.highlight || "").trim();
	if (form && form.toLowerCase() !== word.toLowerCase()) fm.push(`form: "${escapeYaml(form)}"`);
	const added = date(entry.create_time);
	if (added) fm.push(`added: ${added}`);
	fm.push(`reviews: ${Number(entry.review_count) || 0}`);
	const due = date(entry.due_time);
	if (due) fm.push(`next_review: ${due}`);
	fm.push("vocabulary: true");
	// Marked learned in the Book Browser: keep it.
	if (existing && isLearned(existing)) {
		fm.push("learned: true");
		const on = existing.match(/^learned_date:\s*"?([^"\n]*)"?\s*$/m)?.[1]?.trim();
		if (on) fm.push(`learned_date: ${on}`);
	}
	fm.push("---", "");

	const body: string[] = [`# ${word}`, ""];
	if (lookup?.phonetic) body.push(`*${lookup.phonetic}*`, "");
	if (meanings.length) {
		for (const m of meanings) {
			if (m.partOfSpeech) body.push(`**${m.partOfSpeech}**`, "");
			m.definitions.slice(0, 5).forEach((d, i) => body.push(`${i + 1}. ${d}`));
			body.push("");
		}
		if (lookup?.source && lookup.url) body.push(`From [${lookup.source}](${lookup.url})`, "");
	} else {
		body.push("No definition found yet.", "");
	}
	if (context || title) {
		body.push("## Context", "");
		if (context) body.push(`> ${context}`, "");
		if (bookNote) body.push(`From [[${bookNote}]]`, "");
		else if (title) body.push(`From *${title}*`, "");
	}
	// Your own notes on the word survive every sync.
	const mine = existing?.match(/\n## My notes\n([\s\S]*)$/)?.[1]?.trim();
	body.push("## My notes", "", ...(mine ? [mine, ""] : []));
	return fm.join("\n") + body.join("\n");
}

/** The sentence the word was looked up in, with the word in bold. */
function contextText(entry: VocabWord): string {
	const hit = (entry.highlight || entry.word || "").trim();
	const text = [entry.prev_context ?? "", hit ? `**${hit}**` : "", entry.next_context ?? ""]
		.join(" ")
		.replace(/\s+/g, " ")
		.replace(/\s+([,.;:!?])/g, "$1")
		.trim();
	return text === `**${hit}**` ? "" : text;
}

interface BookNote { path: string; basename: string }

/** Book notes by normalized title (and file name), so a word can link to the book it came from. */
function bookNotes(app: App, settings: MoonSyncSettings, vocabFolder: string): Map<string, BookNote> {
	const map = new Map<string, BookNote>();
	const root = normalizePath(settings.outputFolder) + "/";
	for (const file of app.vault.getMarkdownFiles()) {
		if (!file.path.startsWith(root) || file.path.startsWith(vocabFolder + "/")) continue;
		const title = app.metadataCache.getFileCache(file)?.frontmatter?.title;
		for (const t of [typeof title === "string" ? title : "", file.basename]) {
			const k = normalizeTitle(t);
			if (k && !map.has(k)) map.set(k, { path: file.path, basename: file.basename });
		}
	}
	return map;
}

function normalizeTitle(t: string): string {
	return t.toLowerCase().split(/[:(]/)[0].replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9]/g, "");
}

/** Synonymous's Merriam-Webster dictionary key, when that plugin is set up in the same vault. */
async function synonymousKey(app: App): Promise<string> {
	try {
		const data = JSON.parse(await app.vault.adapter.read(normalizePath(`${app.vault.configDir}/plugins/synonymous/data.json`)));
		const key = data?.keys?.mwDictionary ?? data?.mwDictionary;
		return typeof key === "string" ? key.trim() : "";
	} catch {
		return "";
	}
}

// ── Dictionaries ───────────────────────────────────────────────────────────────────────────────────

/** Merriam-Webster when there's a key, then Free Dictionary. Null when a dictionary couldn't be reached (try again later). */
async function lookUp(word: string, key: string): Promise<Lookup | null> {
	try {
		const mw = key ? await fromMerriamWebster(word, key) : null;
		if (mw) return mw;
		const free = await fromFreeDictionary(word);
		return free ?? { meanings: [] };
	} catch (e) {
		console.debug(`MoonSync: dictionary lookup failed for "${word}"`, e);
		return null;
	}
}

async function fromMerriamWebster(word: string, key: string): Promise<Lookup | null> {
	const res = await requestUrl({ url: `https://www.dictionaryapi.com/api/v3/references/collegiate/json/${encodeURIComponent(word)}?key=${encodeURIComponent(key)}`, throw: false });
	if (res.status !== 200) return null;
	const data = res.json as unknown;
	if (!Array.isArray(data)) return null;
	type Entry = { meta?: { id?: string; stems?: string[] }; hwi?: { prs?: Array<{ mw?: string }> }; fl?: string; shortdef?: string[] };
	// Suggestions come back as plain strings; entries as objects. Prefer the word's own entries, then ones it's a form of.
	const all = (data as Entry[]).filter((e) => typeof e === "object" && e);
	const exact = all.filter((e) => e.meta?.id?.split(":")[0].toLowerCase() === word);
	const entries = exact.length ? exact : all.filter((e) => e.meta?.stems?.some((s) => s.toLowerCase() === word));
	const byPart = new Map<string, Meaning>();
	for (const e of entries) {
		const part = e.fl ?? "";
		const m = byPart.get(part) ?? { partOfSpeech: part, definitions: [] };
		m.definitions.push(...(e.shortdef ?? []));
		byPart.set(part, m);
	}
	const meanings = [...byPart.values()].filter((m) => m.definitions.length);
	if (!meanings.length) return null;
	const pr = entries.find((e) => e.hwi?.prs?.[0]?.mw)?.hwi?.prs?.[0]?.mw;
	const head = entries[0].meta?.id?.split(":")[0] ?? word;
	return { phonetic: pr ? `\\${pr}\\` : undefined, meanings, source: "Merriam-Webster", url: `https://www.merriam-webster.com/dictionary/${encodeURIComponent(head)}` };
}

async function fromFreeDictionary(word: string): Promise<Lookup | null> {
	const res = await requestUrl({ url: `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, throw: false });
	if (res.status === 404) return null;
	if (res.status !== 200) throw new Error(`Free Dictionary returned ${res.status}`);
	const data = res.json as unknown;
	if (!Array.isArray(data) || !data.length) return null;
	type Entry = { phonetic?: string; phonetics?: Array<{ text?: string }>; meanings?: Array<{ partOfSpeech?: string; definitions?: Array<{ definition?: string }> }> };
	const byPart = new Map<string, Meaning>();
	for (const e of data as Entry[]) {
		for (const m of e.meanings ?? []) {
			const part = m.partOfSpeech ?? "";
			const meaning = byPart.get(part) ?? { partOfSpeech: part, definitions: [] };
			for (const d of m.definitions ?? []) if (d.definition) meaning.definitions.push(d.definition);
			byPart.set(part, meaning);
		}
	}
	const meanings = [...byPart.values()].filter((m) => m.definitions.length);
	if (!meanings.length) return null;
	const first = (data as Entry[])[0];
	return {
		phonetic: first.phonetic ?? first.phonetics?.find((p) => p.text)?.text,
		meanings,
		source: "Free Dictionary",
		url: `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}`,
	};
}
