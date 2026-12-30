import { decideSharing } from "./site-consent";
import portrait from "../assets/first-visit/nichika.webp?url";
import hello from "../assets/first-visit/hello.mp3?url";
import declined from "../assets/first-visit/declined.mp3?url";
import styles from "../styles/visit-dialog.css?inline";
import type { WelcomeActor } from "./welcome/actor.js";
import type { HeadGesture } from "./welcome/headMotion";

const greeting = "你来啦！有去我的个人网站逛逛吗？\n想让两边记住你选的主题和留言时的名字，得用到 Cookie 呢。可以借用一下吗？";
const farewell = "好吧……我知道了，逛得开心！";

// Cue the expression during the breath before the next Japanese phrase.
// Silent reading uses the Chinese line breaks instead of the audio clock.
type Cue = {
	at: number;
	after?: number;
	face: "excite" | "wait" | "shy";
	tilt?: HeadGesture;
};
const helloCues: Cue[] = [
	{ at: 0, face: "excite", tilt: "warm" },
	{ at: 2.82, face: "wait", tilt: "curious" },
	{ at: 6.34, face: "shy" },
	{ at: 7.26, face: "wait", after: greeting.indexOf("\n") },
	{ at: 14.12, face: "excite", tilt: "listen", after: greeting.indexOf("可以") },
];
const declinedCues: Cue[] = [
	{ at: 0, face: "wait" },
	{ at: 1.36, face: "shy" },
	{ at: 2.86, face: "excite", tilt: "warm", after: farewell.indexOf("逛") },
];

export function showNotice(preview: boolean, seenElsewhere: () => Promise<boolean>) {
	if (!("showModal" in HTMLDialogElement.prototype)) return;
	const dialog = document.createElement("dialog");
	dialog.className = "blog-welcome";
	dialog.setAttribute("aria-labelledby", "bw-name");
	dialog.setAttribute("aria-describedby", "bw-text bw-purpose");
	dialog.innerHTML = `
		<div class="bw-stage">
			<div class="bw-portrait" aria-hidden="true"><canvas></canvas></div>
			<div class="bw-paper" tabindex="-1" autofocus>
				<div class="bw-ribbon">
					<span id="bw-name">七草日花</span>
					<button class="bw-voice" type="button">
						<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
							<path d="M11 4 5.5 9H2v6h3.5l5.5 5Z"/>
							<path class="bw-on" d="M15 8a6 6 0 0 1 0 8"/>
							<path class="bw-on" d="M18 4a11 11 0 0 1 0 16"/>
							<path class="bw-off" d="m16 9 6 6m0-6-6 6"/>
						</svg>
					</button>
				</div>
				<p id="bw-text" aria-live="polite"></p>
				<small class="bw-voice-hint" role="status"></small>
				<footer>
					<div class="bw-info">
						<a href="https://tonks.top/" target="_blank" rel="noopener" data-no-swup>逛逛个人网站
							<svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg>
						</a>
						<small id="bw-purpose">Cookie 跨站同步主题、访客资料和友链进度，并用于访问统计。</small>
					</div>
					<div class="bw-choices"><button type="button">拒绝</button><button type="button">我知道了</button></div>
				</footer>
			</div>
		</div>`;
	const ref = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
	const css = document.createElement("style");
	css.textContent = styles;
	dialog.prepend(css);
	const voice = ref<HTMLButtonElement>(".bw-voice");
	const voiceHint = ref(".bw-voice-hint");
	const choices = ref(".bw-choices");
	const text = ref("#bw-text");
	const audio = new Audio();
	audio.preload = "none";
	let clip = hello;
	let line = greeting;
	let typing = 0;
	let closeTimer = 0;
	let closing = false;
	let refused = false;
	let muted = true;
	let greetingPlayed = false;
	let request = 0;
	let paused = false;
	const motion = matchMedia("(prefers-reduced-motion: reduce)");
	const compact = matchMedia("(max-height: 380px), (max-width: 550px) and (max-height: 640px)");
	const life = new AbortController();
	const { signal } = life;
	const figure = ref(".bw-portrait");
	const canvas = ref<HTMLCanvasElement>("canvas");
	let actor: WelcomeActor | undefined;
	let tracks: typeof import("../assets/first-visit/mouth.json") | undefined;
	let started = false;
	let stillOnly = false;
	let posterTimer = 0;
	const network = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean; effectiveType?: string } }).connection;

	function showStill() {
		figure.classList.add("bw-ready", "bw-still");
	}
	function stopActor() {
		clearTimeout(posterTimer);
		actor?.dispose();
		actor = undefined;
	}
	function fallback() {
		stillOnly = true;
		stopActor();
		if (!signal.aborted && !closing) showStill();
	}
	let cue = helloCues[0];
	function express(next: Cue, changePose = false) {
		if (cue === next && !changePose) return;
		cue = next;
		if (!actor) return;
		const lip = next.face === "excite" ? "smile" : "wait";
		if (changePose) actor.pose(refused ? "smile1" : "smile3", lip, next.face);
		else actor.expression(lip, next.face);
		actor.speaking(typing !== 0);
		if (next.tilt) actor.tilt?.(next.tilt, next.tilt === "curious" ? -1 : 1);
	}
	function followLine(count?: number) {
		if (closing || (count !== undefined && !muted)) return;
		const cues = refused ? declinedCues : helloCues;
		const position = count ?? audio.currentTime;
		for (let i = cues.length - 1; i > 0; i--) {
			const start = count === undefined ? cues[i].at : cues[i].after;
			if (start !== undefined && start >= 0 && start <= position) return express(cues[i]);
		}
		express(cues[0]);
	}
	async function refreshFigure() {
		if (signal.aborted || closing || stillOnly) return;
		const visible = !document.hidden && !compact.matches;
		const preferStill = motion.matches || network?.saveData || network?.effectiveType?.endsWith("2g") || !window.WebGLRenderingContext;
		actor?.play(visible && !preferStill);
		if (!visible) return;
		if (preferStill) {
			showStill();
			return;
		}
		if (actor) {
			figure.classList.remove("bw-still");
			return;
		}
		if (started) return;
		started = true;
		// Do not hold the notice, audio or choices while the optional rig loads.
		posterTimer = window.setTimeout(showStill, 1500);
		try {
			const { loadWelcomeActor } = await import("./welcome/actor.js");
			if (signal.aborted || closing) return;
			const next = await loadWelcomeActor(canvas, signal);
			if (signal.aborted || closing || stillOnly) {
				next.dispose();
				return;
			}
			clearTimeout(posterTimer);
			actor = next;
			void refreshFigure();
			express(cue, true);
			actor.setVocalTrack(() => {
				// Read both tracks on the same frame. Buffering freezes both clocks.
				if (!muted && !audio.paused) followLine();
				if (muted || !tracks) return undefined; // In silent mode follow the typewriter.
				if (audio.ended || audio.paused) return 0;
				const track = refused ? tracks.declined : tracks.hello;
				const frame = audio.currentTime * 24;
				const i = Math.floor(frame);
				return ((track[i] ?? 0) * (1 - frame + i) + (track[i + 1] ?? 0) * (frame - i)) / 255;
			});
			figure.classList.add("bw-ready");
		} catch {
			fallback();
		}
	}
	canvas.addEventListener("webglcontextlost", fallback, { once: true, signal });
	network?.addEventListener?.("change", refreshFigure, { signal });
	for (const query of [motion, compact]) query.addEventListener("change", refreshFigure, { signal });
	document.addEventListener("visibilitychange", refreshFigure, { signal });
	signal.addEventListener("abort", stopActor, { once: true });
	const label = (hint = false) => {
		voiceHint.textContent = hint
			? "点击名字右侧的扬声器，即可播放语音"
			: "";
		voice.title = "AI 合成语音 · " + (muted ? "点击开启声音" : "点击静音");
		voice.setAttribute("aria-label", voice.title);
		voice.setAttribute("aria-pressed", String(!muted));
	};
	function stopWaves() {
		voice.removeAttribute("data-playing");
	}
	function mute(hint = false) {
		request++;
		muted = true;
		audio.pause();
		stopWaves();
		label(hint);
	}
	function finishText() {
		cancelAnimationFrame(typing);
		typing = 0;
		actor?.speaking(false);
		followLine(line.length);
		text.textContent = line;
	}
	function typeLine() {
		cancelAnimationFrame(typing);
		text.setAttribute("aria-label", line);
		if (motion.matches) return finishText();
		actor?.speaking(true);
		const first = document.createTextNode("");
		const rest = document.createElement("span");
		rest.style.visibility = "hidden";
		text.replaceChildren(first, rest);
		const start = performance.now();
		function step() {
			const count = 1 + Math.floor((performance.now() - start) / 41);
			if (count >= line.length) return finishText();
			followLine(count);
			first.data = line.slice(0, count);
			rest.textContent = line.slice(count);
			typing = requestAnimationFrame(step);
		}
		step();
	}
	function cleanup() {
		if (signal.aborted) return;
		life.abort();
		clearTimeout(closeTimer);
		cancelAnimationFrame(typing);
		request++;
		audio.pause();
		audio.removeAttribute("src");
		audio.load();
		dialog.close();
		dialog.remove();
	}
	function dismiss() {
		if (closing) return;
		closing = true;
		clearTimeout(closeTimer);
		request++;
		audio.pause();
		stopWaves();
		dialog.classList.add("bw-leaving");
		if (motion.matches || document.hidden) cleanup();
		else closeTimer = window.setTimeout(cleanup, 220);
	}
	function play() {
		if (closing || muted || document.hidden) return;
		const key = ++request;
		if (!tracks && !stillOnly && !motion.matches && !compact.matches) {
			void import("../assets/first-visit/mouth.json")
				.then(module => { tracks = module.default; })
				.catch(() => { /* Keep following the typewriter without a vocal track. */ });
		}
		if (refused) {
			clearTimeout(closeTimer);
			closeTimer = window.setTimeout(dismiss, 8200);
		}
		if (audio.getAttribute("src") !== clip) {
			stopWaves();
			audio.src = clip;
		}
		void audio.play().catch((error) => {
			if (request !== key || closing) return;
			mute(error?.name === "NotAllowedError");
			if (refused) {
				clearTimeout(closeTimer);
				closeTimer = window.setTimeout(dismiss, 2000);
			}
		});
	}
	function choose(agree: boolean) {
		if (closing || refused) return;
		if (!preview) decideSharing(agree);
		if (agree) return dismiss();
		refused = true;
		express(declinedCues[0], true);
		text.style.minHeight = text.offsetHeight + "px";
		line = farewell;
		typeLine();
		ref("footer").style.visibility = "hidden";
		ref("footer").inert = true;
		ref(".bw-paper").focus({ preventScroll: true });
		clip = declined;
		// A click on the consent controls shouldn't unlock previously unheard audio.
		if (muted || !greetingPlayed) {
			mute();
			closeTimer = window.setTimeout(dismiss, 1900);
		} else play();
	}
	// Sound enabled and sound playing are different while buffering or between lines.
	audio.addEventListener("playing", () => {
		if (muted || closing || document.hidden || audio.paused) return;
		if (!refused) greetingPlayed = true;
		voice.setAttribute("data-playing", "");
	}, { signal });
	for (const event of ["pause", "waiting", "error", "ended"]) {
		audio.addEventListener(event, stopWaves, { signal });
	}
	audio.addEventListener("ended", () => {
		if (refused) dismiss();
	}, { signal });
	voice.onclick = () => {
		if (closing) return;
		if (muted) {
			muted = false;
			label();
			play();
		} else {
			mute();
			if (refused) {
				clearTimeout(closeTimer);
				closeTimer = window.setTimeout(dismiss, 1100);
			}
		}
	};
	choices.children[0].addEventListener("click", () => choose(false));
	choices.children[1].addEventListener("click", () => choose(true));
	text.onclick = () => refused ? dismiss() : finishText();
	dialog.oncancel = (event) => {
		event.preventDefault();
		if (refused) dismiss();
		else choose(false);
	};
	window.addEventListener("pagehide", cleanup, { once: true, signal });
	window.addEventListener("storage", (event) => {
		if (!preview && !refused && event.key === "welcome_shown_version") {
			void seenElsewhere().then((seen) => { if (seen && !refused) dismiss(); });
		}
	}, { signal });
	document.addEventListener("visibilitychange", async () => {
		if (document.hidden) {
			request++;
			paused = !audio.paused;
			if (refused && paused) clearTimeout(closeTimer);
			audio.pause();
			stopWaves();
		} else {
			const key = request;
			if (!preview && !refused && await seenElsewhere() && !refused) return dismiss();
			if (paused && !document.hidden && !muted && !closing && key === request) play();
		}
	}, { signal });
	// A CSS background is not fetched in the compact, text-only layout.
	dialog.style.setProperty("--bw-picture", `url("${portrait}")`);
	label(true);
	document.body.append(dialog);
	dialog.showModal();
	typeLine();
	void refreshFigure();
}
