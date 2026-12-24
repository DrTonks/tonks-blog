import { seenOnPeer } from "./noticeBridge";
import { NOTICE_VERSION, alreadySeen, markSeen } from "./site-consent";

async function seenHereOrOnPeer() {
	if (alreadySeen()) return true;
	if (!await seenOnPeer(NOTICE_VERSION, import.meta.env.PUBLIC_HOME_DEV_PORT)) return alreadySeen();
	markSeen();
	return true;
}

async function start() {
	if (window.top !== window || document.documentElement.hasAttribute("data-reading")) return;
	const preview = import.meta.env.DEV && new URLSearchParams(location.search).get("welcome") === "1";
	if (!preview && alreadySeen()) return;
	// Check the other site during the hexagon intro. Do not delay page reveal.
	const loader = document.getElementById("initial-loading-screen");
	const revealed = !loader || loader.dataset.complete === "true" ? Promise.resolve() :
		new Promise<void>((resolve) => window.addEventListener("tonks:initial-loader:done", () => resolve(), { once: true }));
	if (!preview && await seenHereOrOnPeer()) return;
	const { showNotice } = await import("./visit-dialog");
	await revealed;
	if (document.hidden) {
		await new Promise<void>((resolve) => document.addEventListener("visibilitychange", () => resolve(), { once: true }));
		if (!preview && await seenHereOrOnPeer()) return;
	}
	if (document.documentElement.hasAttribute("data-reading") || document.querySelector("dialog[open]")) return;
	if (preview || !alreadySeen()) showNotice(preview, seenHereOrOnPeer);
}

// The page remains usable when the optional dialog chunk is unavailable.
void start().catch(() => {});
