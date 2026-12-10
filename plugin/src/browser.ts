// The book browser: MoonSync's base, with a plain toolbar. Its pane is marked with a class while it shows the
// browser base, and styles.css hides the Bases buttons it doesn't need. Bases' search box sits in the toolbar,
// always open, so Ctrl+F (Bases' own Find) and a click both land in it.

import { BookInsightsView, INSIGHTS_VIEW } from "./insights";
import { App, Platform, Plugin, TFile, View, WorkspaceLeaf, debounce, normalizePath } from "obsidian";

const BROWSER_CLASS = "moonsync-book-browser";
const SEARCH_ITEM = "moonsync-search-item";
const PLACEHOLDER = "Search books";

interface BasesLeafView extends View {
	file?: TFile | null;
	controller?: BasesController;
}

interface BasesController {
	updateSearchQuery?: (query: string) => void;
	getQueryViewNames?: () => string[];
	selectView?: (name: string) => void;
	view?: { type?: string };
}

export class BookBrowser {
	private watched = new WeakSet<object>();
	private wired = new WeakSet<HTMLElement>();
	private focused = new WeakSet<object>();

	private lastStatusPull = 0;

	/** `onOpen`: run when the browser is opened (at most every 5 minutes), to pull fresh reading statuses. */
	constructor(private plugin: Plugin, private browserPath: () => string, private onOpen?: () => Promise<unknown>) {}

	get app(): App {
		return this.plugin.app;
	}

	onload(): void {
		const refresh = debounce(() => this.refresh(), 50, true);
		this.plugin.registerEvent(this.app.workspace.on("layout-change", refresh));
		this.plugin.registerEvent(this.app.workspace.on("active-leaf-change", refresh));
		this.plugin.registerEvent(this.app.workspace.on("file-open", (file) => {
			refresh();
			if (file?.path === normalizePath(this.browserPath())) this.pullOnOpen();
		}));
		this.app.workspace.onLayoutReady(() => this.refresh());
		this.plugin.register(() => this.clear());
		// An Insights tab for the book browser: stats on the books it shows (Bases view types need Obsidian 1.10+).
		(this.plugin as unknown as { registerBasesView?: (type: string, spec: object) => void }).registerBasesView?.(INSIGHTS_VIEW, {
			name: "Insights",
			icon: "chart-bar",
			factory: (controller: BasesController, containerEl: HTMLElement) => new BookInsightsView(controller as never, containerEl, {
				open: (file) => void this.app.workspace.getLeaf(false).openFile(file),
				view: (name) => {
					if ((controller.getQueryViewNames?.() ?? []).includes(name)) controller.selectView?.(name);
				},
			}),
		});
		this.plugin.addCommand({
			id: "search-books",
			name: "Search books",
			callback: () => void this.searchBooks(),
		});
	}

	private pullOnOpen(): void {
		if (!this.onOpen || Date.now() - this.lastStatusPull < 5 * 60_000) return;
		this.lastStatusPull = Date.now();
		void this.onOpen().catch((e) => console.debug("MoonSync: status refresh on open failed", e));
	}

	refresh(): void {
		for (const leaf of this.app.workspace.getLeavesOfType("bases")) {
			const view = leaf.view as BasesLeafView;
			// Bases redraws its toolbar often: put the search box back whenever it goes missing.
			if (!this.watched.has(view)) {
				this.watched.add(view);
				let queued = false;
				const observer = new MutationObserver(() => {
					if (queued) return;
					queued = true;
					window.requestAnimationFrame(() => {
						queued = false;
						this.sync(view);
					});
				});
				observer.observe(view.containerEl, { childList: true, subtree: true });
				this.plugin.register(() => observer.disconnect());
			}
			this.sync(view);
		}
	}

	private isBrowser(view: BasesLeafView): boolean {
		return view.file instanceof TFile && view.file.path === normalizePath(this.browserPath());
	}

	private sync(view: BasesLeafView): void {
		const el = view.containerEl;
		const on = this.isBrowser(view);
		el.toggleClass(BROWSER_CLASS, on);
		this.placeSearchBox(el, on);
		const search = el.querySelector<HTMLInputElement>(`.${SEARCH_ITEM} input, .bases-search-row input`);
		if (!search) return;
		if (!on) {
			if (search.placeholder === PLACEHOLDER) search.placeholder = "Find...";
			return;
		}
		if (search.placeholder !== PLACEHOLDER) search.placeholder = PLACEHOLDER;
		// Bases only listens while its own search is open; pass what's typed (and cleared) straight to the view.
		if (!this.wired.has(search)) {
			this.wired.add(search);
			const apply = () => {
				if (!this.isBrowser(view)) return;
				const controller = view.controller;
				const query = search.value.trim();
				// Insights has nothing to search: typing there switches to All books, keeping the box focused.
				if (query && controller?.view?.type === INSIGHTS_VIEW && (controller.getQueryViewNames?.() ?? []).includes("All books")) {
					controller.selectView?.("All books");
					window.setTimeout(() => {
						const box = view.containerEl.querySelector<HTMLInputElement>(`.${SEARCH_ITEM} input, .bases-search-row input`);
						if (box && document.activeElement !== box) {
							box.focus();
							box.setSelectionRange(box.value.length, box.value.length);
						}
					}, 0);
				}
				controller?.updateSearchQuery?.(query);
			};
			this.plugin.registerDomEvent(search, "input", apply);
			this.plugin.registerDomEvent(search, "search" as keyof HTMLElementEventMap, apply);
			this.plugin.registerDomEvent(search, "keydown", (e: KeyboardEvent) => {
				if (e.key === "Escape" && search.value) {
					e.preventDefault();
					e.stopPropagation();
					search.value = "";
					apply();
				}
			});
			const clear = search.parentElement?.querySelector<HTMLElement>(".search-input-clear-button");
			if (clear) this.plugin.registerDomEvent(clear, "click", () => {
				search.value = "";
				apply();
			});
		}
		// On desktop the box is ready to type in when the browser opens (not on phones: the keyboard would cover it).
		if (!this.focused.has(view) && !Platform.isMobile && this.app.workspace.getMostRecentLeaf()?.view === view) {
			this.focused.add(view);
			window.setTimeout(() => search.focus(), 0);
		}
	}

	/**
	 * Moves Bases' search box into the toolbar (before Sort) for the browser, and back into its own row for any other
	 * base shown in the same tab. On phones the box goes in that row instead, on its own line under the toolbar.
	 */
	private placeSearchBox(el: HTMLElement, inToolbar: boolean): void {
		const toolbar = el.querySelector<HTMLElement>(".bases-toolbar");
		const row = el.querySelector<HTMLElement>(".bases-search-row");
		if (!toolbar || !row) return;
		let item = el.querySelector<HTMLElement>(`.${SEARCH_ITEM}`);
		const box = (item ?? row).querySelector<HTMLElement>(".search-input-container");
		if (inToolbar) {
			if (!item) item = createDiv({ cls: `bases-toolbar-item ${SEARCH_ITEM}` });
			if (Platform.isMobile) {
				if (item.parentElement !== row) row.appendChild(item);
			} else if (item.parentElement !== toolbar) {
				toolbar.insertBefore(item, toolbar.querySelector(".bases-toolbar-sort-menu"));
			}
			if (box && box.parentElement !== item) item.appendChild(box);
		} else if (item) {
			if (box) row.appendChild(box);
			item.remove();
		}
	}

	/** Opens the browser (if it isn't open) and puts the cursor in its search box. */
	private async searchBooks(): Promise<void> {
		const path = normalizePath(this.browserPath());
		const find = () => this.app.workspace.getLeavesOfType("bases").find((l) => (l.view as BasesLeafView).file?.path === path);
		let leaf: WorkspaceLeaf | undefined = find();
		if (!leaf) {
			const file = this.app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile)) return;
			leaf = this.app.workspace.getLeaf(false);
			await leaf.openFile(file);
		}
		await this.app.workspace.revealLeaf(leaf);
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
		for (let i = 0; i < 20; i++) {
			const input = leaf.view.containerEl.querySelector<HTMLInputElement>(`.${SEARCH_ITEM} input`);
			if (input) {
				input.focus();
				input.select();
				return;
			}
			await new Promise((r) => window.setTimeout(r, 50));
		}
	}

	private clear(): void {
		for (const leaf of this.app.workspace.getLeavesOfType("bases")) {
			const el = leaf.view.containerEl;
			this.placeSearchBox(el, false);
			el.removeClass(BROWSER_CLASS);
			const search = el.querySelector<HTMLInputElement>(".bases-search-row input");
			if (search?.placeholder === PLACEHOLDER) search.placeholder = "Find...";
		}
	}
}
