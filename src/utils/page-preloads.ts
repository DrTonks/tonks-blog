import type { Swup } from "@swup/astro/client";

// @swup/preload-plugin 3.2 keys hovered links by absolute href, while
// page:load looks them up by path. Both public hooks expose the same
// path + query (without the fragment). Only bridge the in-flight interval.
export function reusePagePreloads(swup: Swup) {
	if (!swup.findPlugin("SwupPreloadPlugin")) return;
	const pending = new Map<string, ReturnType<Swup["fetchPage"]>>();
	swup.hooks.replace("page:preload", async (visit, args, next) => {
		const { url } = args;
		const existing = pending.get(url);
		if (existing) return (args.page = await existing);
		const request = next!(visit, args);
		pending.set(url, request);
		try {
			return await request;
		} finally {
			pending.delete(url);
		}
	});

	swup.hooks.replace("page:load", async (visit, args, next) => {
		const { method, headers, body, signal } = args.options;
		const request = pending.get(visit.to.url);
		if (request && visit.cache.read && (!method || method === "GET") && !headers && !body && !signal) {
			// A failed speculative request must not cancel the actual click.
			const page = await request.catch(() => undefined);
			if (page) {
				// Other page:load hooks use args.page to warm the incoming CSS.
				args.page = page;
				args.cache = false;
				return page;
			}
		}
		return next!(visit, args);
	});
}
