export const AWAY_PAGE_TITLE = "再逛逛呗~不要走嘛(╥﹏╥)";

interface VisibilityTitleRuntime extends Window {
	__tonksVisibilityTitleCleanup?: () => void;
}

export interface VisibilityTitleState {
	pageTitle: string;
	visibleTitle: string;
}

export function resolveVisibilityTitle(
	visibleTitle: string,
	currentTitle: string,
	hidden: boolean,
): VisibilityTitleState {
	const nextVisibleTitle =
		currentTitle && currentTitle !== AWAY_PAGE_TITLE
			? currentTitle
			: visibleTitle;

	return {
		pageTitle: hidden ? AWAY_PAGE_TITLE : nextVisibleTitle,
		visibleTitle: nextVisibleTitle,
	};
}

export function installVisibilityTitle() {
	if (typeof window === "undefined" || typeof document === "undefined") return;

	const runtime = window as VisibilityTitleRuntime;
	if (runtime.__tonksVisibilityTitleCleanup) return;

	let visibleTitle = document.title;
	let awayTimer: number | undefined;
	let wasHidden = document.hidden;
	let leaving = false;

	// Only a visible → hidden transition starts a reminder. Updating the title
	// during a route change must not restart the countdown.
	const syncTitle = () => {
		const next = resolveVisibilityTitle(visibleTitle, document.title, awayTimer !== undefined);
		visibleTitle = next.visibleTitle;
		if (next.pageTitle && document.title !== next.pageTitle) document.title = next.pageTitle;
	};

	const restore = () => {
		window.clearTimeout(awayTimer);
		awayTimer = undefined;
		syncTitle();
	};
	const visibilityChanged = () => {
		const hidden = document.hidden;
		if (!hidden) restore();
		else if (!wasHidden && !leaving) {
			awayTimer = window.setTimeout(restore, 12_000);
			syncTitle();
		}
		wasHidden = hidden;
	};
	const pageHidden = () => {
		leaving = true;
		restore();
	};
	const pageShown = () => {
		leaving = false;
		wasHidden = document.hidden;
		restore();
	};

	const titleObserver = new MutationObserver(syncTitle);
	titleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
	document.addEventListener("visibilitychange", visibilityChanged);
	document.addEventListener("freeze", restore);
	window.addEventListener("pagehide", pageHidden);
	window.addEventListener("pageshow", pageShown);

	runtime.__tonksVisibilityTitleCleanup = () => {
		titleObserver.disconnect();
		document.removeEventListener("visibilitychange", visibilityChanged);
		document.removeEventListener("freeze", restore);
		window.removeEventListener("pagehide", pageHidden);
		window.removeEventListener("pageshow", pageShown);
		restore();
		delete runtime.__tonksVisibilityTitleCleanup;
	};
}
