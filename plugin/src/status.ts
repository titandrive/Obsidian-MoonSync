// Reading status comes from Hardcover, not from progress: you mark a book read, paused or abandoned there, and
// MoonSync copies that into each linked note's hardcover_status. The book browser's views and Insights go by it.
// Hardcover can't tell MoonSync about a change, so it's pulled on every sync, when the book browser opens, and
// with the "Refresh Hardcover status" command.

import { App, TFile, normalizePath } from "obsidian";
import { HARDCOVER_STATUS_NAMES, fetchHardcoverStatuses } from "./hardcover";
import { MoonSyncSettings } from "./types";

/** Updates hardcover_status in every linked note under the books folder; returns how many notes changed. */
export async function pullHardcoverStatuses(app: App, settings: MoonSyncSettings): Promise<number> {
	if (!settings.hardcoverEnabled || !settings.hardcoverToken) return 0;
	const statuses = await fetchHardcoverStatuses(settings.hardcoverToken);
	const root = normalizePath(settings.outputFolder) + "/";
	let changed = 0;
	for (const file of app.vault.getMarkdownFiles()) {
		if (!file.path.startsWith(root)) continue;
		// Read the file, not the metadata cache: notes written moments ago in this sync may not be cached yet.
		const text = await app.vault.read(file);
		const fm = /^---\n([\s\S]*?)\n---/.exec(text)?.[1];
		const id = fm ? Number(/^hardcover_id:\s*"?(\d+)"?\s*$/m.exec(fm)?.[1]) : NaN;
		if (!Number.isFinite(id)) continue;
		const want = HARDCOVER_STATUS_NAMES[statuses.get(id) ?? -1] ?? null;
		const have = /^hardcover_status:\s*"?([^"\n]*)"?\s*$/m.exec(fm!)?.[1] ?? null;
		if (want === have) continue;
		await setStatus(app, file, want);
		changed++;
	}
	return changed;
}

async function setStatus(app: App, file: TFile, status: string | null): Promise<void> {
	await app.vault.process(file, (text) => {
		const m = /^---\n([\s\S]*?)\n---/.exec(text);
		if (!m) return text;
		let fm = m[1].replace(/^hardcover_status:.*\n?/gm, "").replace(/\n+$/, "");
		if (status) fm += `\nhardcover_status: "${status}"`;
		return `---\n${fm}\n---` + text.slice(m[0].length);
	});
}
