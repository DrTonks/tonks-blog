// Shared contract with tonks-home. An acknowledgement is never permission.
export const NOTICE_VERSION = "1.5";
const readKey = "welcome_shown_version";
const grant = "tonks_consent";
const sharedRead = "tonks_notice";
const sharedValues = [
	"tonks_theme",
	"tonks_community_identity",
	"tonks_community_profile",
	"tonks_friend_application_tokens",
] as const;

function cookie(name: string): string {
	try {
		const prefix = name + "=";
		const row = document.cookie.split(/;\s*/).find((s) => s.startsWith(prefix));
		return row ? decodeURIComponent(row.slice(prefix.length)) : "";
	} catch {
		return "";
	}
}

// Also checked by the inline, pre-paint theme / analytics bootstrap.
export function allowsSharing(): boolean {
	return typeof document !== "undefined" &&
		document.documentElement.dataset.reading === undefined &&
		cookie(grant) === "allow";
}

export function markSeen(): void {
	try { localStorage.setItem(readKey, NOTICE_VERSION); } catch { /* Session only. */ }
}

export function alreadySeen(): boolean {
	try {
		if (localStorage.getItem(readKey) === NOTICE_VERSION) return true;
	} catch { /* Check the cross-site grant below. */ }
	if (allowsSharing() && cookie(sharedRead) === NOTICE_VERSION) {
		markSeen();
		return true;
	}
	return false;
}

function set(name: string, value: string, shared: boolean) {
	const scope = shared ? "; Domain=.tonks.top; Secure" : "";
	try {
		// biome-ignore lint/suspicious/noDocumentCookie: first-party preference shared by both sites
		document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${value ? 31536000 : 0}; SameSite=Lax${scope}`;
	} catch { /* A browser can disable cookies separately from local storage. */ }
}

export function decideSharing(agree: boolean): void {
	if (document.documentElement.dataset.reading !== undefined) return;
	const host = location.hostname;
	const domain = host === "tonks.top" || host === "blog.tonks.top";
	markSeen();
	if (!agree) {
		for (const key of [grant, sharedRead, ...sharedValues]) {
			set(key, "", false);
			if (domain) set(key, "", true);
		}
		return;
	}
	set(grant, "allow", domain);
	if (!allowsSharing()) return;
	set(sharedRead, NOTICE_VERSION, domain);
	window.dispatchEvent(new Event("tonks:cookie-allowed"));
}
