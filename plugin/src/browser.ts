// The book browser: MoonSync's base, with a plain toolbar. Its pane is marked with a class while it shows the
// browser base, and styles.css hides the Bases buttons it doesn't need.

import { App, Plugin, TFile, debounce, normalizePath } from "obsidian";

const BROWSER_CLASS = "moonsync-book-browser";

export class BookBrowser {
	constructor(private plugin: Plugin, private browserPath: () => string) {}

	get app(): App {
		return this.plugin.app;
	}

	onload(): void {
		const refresh = debounce(() => this.refresh(), 50, true);
		this.plugin.registerEvent(this.app.workspace.on("layout-change", refresh));
		this.plugin.registerEvent(this.app.workspace.on("active-leaf-change", refresh));
		this.plugin.registerEvent(this.app.workspace.on("file-open", refresh));
		this.app.workspace.onLayoutReady(() => this.refresh());
		this.plugin.register(() => this.clear());
	}

	refresh(): void {
		const path = normalizePath(this.browserPath());
		for (const leaf of this.app.workspace.getLeavesOfType("bases")) {
			const file = (leaf.view as unknown as { file?: TFile | null }).file;
			leaf.view.containerEl.toggleClass(BROWSER_CLASS, file?.path === path);
		}
	}

	private clear(): void {
		for (const leaf of this.app.workspace.getLeavesOfType("bases")) leaf.view.containerEl.removeClass(BROWSER_CLASS);
	}
}
