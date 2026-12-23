<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte/dist/OfflineIcon.svelte";
import type { NavbarIcons } from "@/utils/navbar-icons.server";
import { siteConfig } from "../../config";
import { onMount } from "svelte";
import { DARK_MODE, LIGHT_MODE } from "@constants/constants";
import type { AccentPreset } from "@/types/config";
import {
	AVATAR_MOBILE_QUERY,
	AVATAR_PARTICLES_CHANGE,
	REDUCED_MOTION_QUERY,
	getAvatarParticlesEnabled,
	isAvatarParticlesSupported,
	setAvatarParticlesEnabled,
	getAccent,
	getWavesEnabled,
	setAccent,
	setThemeFromPoint,
	setWavesEnabled,
} from "@utils/setting-utils";

import { BANNER_CAROUSEL_CHANGE, getBannerCarouselEnabled, setBannerCarouselEnabled } from "@utils/banner-carousel-preference";

export let icons: NavbarIcons["settings"];

let bannerCarouselEnabled = getBannerCarouselEnabled();
const accentPresets: { id: AccentPreset; label: string }[] = [
	{ id: "blue", label: "蓝色" },
	{ id: "gold", label: "金色" },
];

let gridEnabled = false;
function syncLayout() {
 gridEnabled = (localStorage.getItem("postListLayout") || siteConfig.postListLayout.defaultMode) === "grid";
}
function toggleGrid() {
 gridEnabled = !gridEnabled;
 const layout = gridEnabled ? "grid" : "list";
 localStorage.setItem("postListLayout", layout);
 window.dispatchEvent(new CustomEvent("layoutChange", { detail: { layout } }));
}

let lightAccent = getAccent("light");
let darkAccent = getAccent("dark");
let wavesEnabled = getWavesEnabled();
let avatarParticlesEnabled = getAvatarParticlesEnabled();
let avatarSupported = isAvatarParticlesSupported();
let avatarMobile = window.matchMedia(AVATAR_MOBILE_QUERY).matches;
let avatarReducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;

function toggleAvatarParticles() {
	if (avatarMobile || avatarReducedMotion || !avatarSupported) return;
	setAvatarParticlesEnabled(!avatarParticlesEnabled);
}
let activeThemeMode: "light" | "dark" = document.documentElement.classList.contains("dark") ? "dark" : "light";

function chooseAccent(mode: "light" | "dark", preset: AccentPreset) {
	if (mode === "light") {
		lightAccent = preset;
	} else {
		darkAccent = preset;
	}
	setAccent(mode, preset);
}

function toggleWaves() {
	wavesEnabled = !wavesEnabled;
	setWavesEnabled(wavesEnabled);
}

function syncThemeMode() {
	activeThemeMode = document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function applyThemeMode(mode: "light" | "dark", x: number, y: number) {
	const theme = mode === "dark" ? DARK_MODE : LIGHT_MODE;
	if (mode === activeThemeMode && localStorage.getItem("theme") === theme) return;
	if (!setThemeFromPoint(theme, x, y)) return;
	activeThemeMode = mode;
}

function chooseThemeMode(mode: "light" | "dark", event: MouseEvent) {
	if ((event.target as HTMLElement).closest("button")) return;
	applyThemeMode(mode, event.clientX, event.clientY);
}

function handleThemeModeKeydown(mode: "light" | "dark", event: KeyboardEvent) {
	if (event.key !== "Enter" && event.key !== " ") return;
	event.preventDefault();
	applyThemeMode(mode, innerWidth / 2, innerHeight / 2);
}

const readingMode = document.documentElement.hasAttribute("data-reading");
let readingSaveFailed = false;
function toggleReadingMode() {
	try {
		if (readingMode) localStorage.removeItem("tonks-lite");
		else localStorage.setItem("tonks-lite", "1");
	} catch {
		readingSaveFailed = true;
		return;
	}
	// Rebuild observers and resource loaders only when opting back into the full UI.
	window.location.reload();
}
onMount(() => {
	const syncBannerCarousel = () => { bannerCarouselEnabled = getBannerCarouselEnabled(); };
	window.addEventListener(BANNER_CAROUSEL_CHANGE, syncBannerCarousel);
	window.addEventListener("storage", syncBannerCarousel);
	syncBannerCarousel();
	const mobileQuery = window.matchMedia(AVATAR_MOBILE_QUERY);
	const motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
	const syncAvatarParticles = () => {
		avatarParticlesEnabled = getAvatarParticlesEnabled();
		avatarSupported = isAvatarParticlesSupported();
		avatarMobile = mobileQuery.matches;
		avatarReducedMotion = motionQuery.matches;
	};
	mobileQuery.addEventListener("change", syncAvatarParticles);
	motionQuery.addEventListener("change", syncAvatarParticles);
	window.addEventListener(AVATAR_PARTICLES_CHANGE, syncAvatarParticles);
	document.addEventListener("astro:page-load", syncAvatarParticles);
	syncAvatarParticles();
 syncLayout();
 window.addEventListener("layoutChange", syncLayout);
 window.addEventListener("storage", syncLayout);
	const handleThemeChange = () => requestAnimationFrame(syncThemeMode);
	window.addEventListener("theme-change", handleThemeChange);
	document.addEventListener("astro:page-load", handleThemeChange);
	handleThemeChange();
	return () => {
		window.removeEventListener(BANNER_CAROUSEL_CHANGE, syncBannerCarousel);
		window.removeEventListener("storage", syncBannerCarousel);
		mobileQuery.removeEventListener("change", syncAvatarParticles);
		motionQuery.removeEventListener("change", syncAvatarParticles);
		window.removeEventListener(AVATAR_PARTICLES_CHANGE, syncAvatarParticles);
		document.removeEventListener("astro:page-load", syncAvatarParticles);
 window.removeEventListener("layoutChange", syncLayout);
 window.removeEventListener("storage", syncLayout);
		window.removeEventListener("theme-change", handleThemeChange);
		document.removeEventListener("astro:page-load", handleThemeChange);
	};
});
</script>

<div id="display-setting" class="font-hanalei float-panel float-panel-closed absolute transition-all w-80 right-4 px-4 py-4">
	<button type="button" role="switch" aria-checked={readingMode} aria-label="极简阅读"
		on:click={toggleReadingMode}
		class="wave-setting-row flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[var(--primary)] transition-colors hover:bg-[var(--btn-plain-bg-hover)]">
		<span class="flex items-center gap-2 font-medium">
			<svg aria-hidden="true" width="1.25rem" height="1.25rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
				<path d="M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14" />
			</svg>
			极简阅读
		</span>
		<span class:enabled={readingMode} class="wave-switch" aria-hidden="true"><span></span></span>
	</button>
	{#if readingSaveFailed}
		<p role="status" class="px-3 py-1 text-sm">无法保存阅读偏好，请允许本站使用本地存储。</p>
	{/if}
	<div class="my-3 h-px bg-black/10 dark:bg-white/10"></div>
    {#if !siteConfig.themeColor.fixed}
    <div class="mb-3 flex flex-row items-center justify-between gap-2">
        <div class="relative ml-3 flex gap-2 text-lg font-bold text-neutral-900 transition dark:text-neutral-100
            before:w-1 before:h-4 before:rounded-md before:bg-[var(--primary)]
            before:absolute before:-left-3 before:top-[0.33rem]"
        >
            {i18n(I18nKey.themeColor)}
        </div>
        <span class="theme-color-hint">点击切换到对应主题</span>
    </div>

    <div class="accent-groups">
        <div
            class:active={activeThemeMode === "light"}
            class="accent-group"
            data-mode="light"
            role="button"
            tabindex="0"
            aria-pressed={activeThemeMode === "light"}
            aria-label="切换到亮色主题"
            on:click={(event) => chooseThemeMode("light", event)}
            on:keydown={(event) => handleThemeModeKeydown("light", event)}
        >
            <div class="accent-group__label">
                <Icon icon={icons.lightModeOutlineRounded}></Icon>
                <span>亮色主题</span>
            </div>
            <div class="accent-options">
                {#each accentPresets as preset}
                    <button
                        type="button"
                        class:active={lightAccent === preset.id}
                        class="accent-option"
                        data-preset={preset.id}
                        aria-pressed={lightAccent === preset.id}
                        aria-label={`亮色主题：${preset.label}`}
                        on:click|stopPropagation={() => chooseAccent("light", preset.id)}
                        on:keydown|stopPropagation
                    >
                        <span class="accent-option__swatch" aria-hidden="true"></span>
                        <span>{preset.label}</span>
                        <span
                            class:visible={lightAccent === preset.id}
                            class="accent-option__check"
                            aria-hidden="true"
                        >
                            <Icon icon={icons.checkRounded}></Icon>
                        </span>
                    </button>
                {/each}
            </div>
        </div>

        <div
            class:active={activeThemeMode === "dark"}
            class="accent-group"
            data-mode="dark"
            role="button"
            tabindex="0"
            aria-pressed={activeThemeMode === "dark"}
            aria-label="切换到暗色主题"
            on:click={(event) => chooseThemeMode("dark", event)}
            on:keydown={(event) => handleThemeModeKeydown("dark", event)}
        >
            <div class="accent-group__label">
                <Icon icon={icons.darkModeOutlineRounded}></Icon>
                <span>暗色主题</span>
            </div>
            <div class="accent-options">
                {#each accentPresets as preset}
                    <button
                        type="button"
                        class:active={darkAccent === preset.id}
                        class="accent-option"
                        data-preset={preset.id}
                        aria-pressed={darkAccent === preset.id}
                        aria-label={`暗色主题：${preset.label}`}
                        on:click|stopPropagation={() => chooseAccent("dark", preset.id)}
                        on:keydown|stopPropagation
                    >
                        <span class="accent-option__swatch" aria-hidden="true"></span>
                        <span>{preset.label}</span>
                        <span
                            class:visible={darkAccent === preset.id}
                            class="accent-option__check"
                            aria-hidden="true"
                        >
                            <Icon icon={icons.checkRounded}></Icon>
                        </span>
                    </button>
                {/each}
            </div>
        </div>
    </div>

	<div class="my-4 h-px bg-black/10 dark:bg-white/10"></div>
    {/if}
	<div class="mb-2 ml-3 flex items-center gap-2 font-bold text-lg text-neutral-900 dark:text-neutral-100 relative
		before:absolute before:-left-3 before:top-[0.33rem] before:h-4 before:w-1 before:rounded-md before:bg-[var(--primary)]">
		<Icon icon={icons.wallpaperOutlineRounded} class="text-[1.15rem]"></Icon>
		显示效果
	</div>
	{#if !readingMode}
	{#if siteConfig.banner.enable && siteConfig.banner.carousel?.enable}
	<button
		type="button"
		role="switch"
		aria-checked={bannerCarouselEnabled}
		aria-label="壁纸自动轮播"
		on:click={() => setBannerCarouselEnabled(!bannerCarouselEnabled)}
		class="wave-setting-row flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[var(--primary)] transition-colors hover:bg-[var(--btn-plain-bg-hover)]"
	>
		<span class="flex items-center gap-2 font-medium">
			<Icon icon={icons.wallpaperOutlineRounded} class="text-[1.25rem]"></Icon>
			壁纸自动轮播
		</span>
		<span class:enabled={bannerCarouselEnabled} class="wave-switch" aria-hidden="true"><span></span></span>
	</button>
	{/if}
	<button
		type="button"
		role="switch"
		aria-checked={wavesEnabled}
		aria-label="水波纹动画"
		on:click={toggleWaves}
		class="wave-setting-row flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[var(--primary)] transition-colors hover:bg-[var(--btn-plain-bg-hover)]"
	>
		<span class="flex items-center gap-2 font-medium">
			<Icon icon={icons.wavesRounded} class="text-[1.25rem]"></Icon>
			水波纹动画
		</span>
		<span class:enabled={wavesEnabled} class="wave-switch" aria-hidden="true"><span></span></span>
	</button>
	<button
		type="button"
		role="switch"
		aria-checked={avatarParticlesEnabled && avatarSupported && !avatarMobile && !avatarReducedMotion}
		aria-label="头像粒子化主题过渡"
		aria-describedby="avatar-particles-hint"
		disabled={avatarMobile || avatarReducedMotion || !avatarSupported}
		on:click={toggleAvatarParticles}
		class="wave-setting-row avatar-particles-setting flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[var(--primary)] transition-colors hover:bg-[var(--btn-plain-bg-hover)]"
	>
		<span class="flex flex-col gap-0.5">
			<span class="flex items-center gap-2 font-medium">
				<Icon icon={icons.blurOnRounded} class="text-[1.25rem]"></Icon>
				头像粒子化主题过渡
			</span>
			<span id="avatar-particles-hint" class="text-xs text-[var(--content-meta)]">
				{avatarMobile ? "当前设备不启用" : avatarReducedMotion ? "已遵循减少动态效果" : !avatarSupported ? "当前浏览器无法启用" : "仅桌面 · 主题切换时生效"}
			</span>
		</span>
		<span class:enabled={avatarParticlesEnabled && avatarSupported && !avatarMobile && !avatarReducedMotion} class="wave-switch" aria-hidden="true"><span></span></span>
	</button>
	{/if}
    {#if siteConfig.postListLayout.allowSwitch}
    <button type="button" role="switch" aria-checked={gridEnabled} aria-label="首页网格状布局" on:click={toggleGrid}
      class="wave-setting-row flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[var(--primary)] transition-colors hover:bg-[var(--btn-plain-bg-hover)]">
      <span class="flex items-center gap-2 font-medium"><Icon icon={icons.gridViewOutlineRounded} class="text-[1.25rem]" />首页网格状布局</span>
      <span class:enabled={gridEnabled} class="wave-switch" aria-hidden="true"><span></span></span>
    </button>
    {/if}
</div>


<style lang="stylus">
    #display-setting
      max-height calc(100dvh - 6rem)
      overflow-y auto


    .accent-groups
      display grid
      gap 0.75rem

    .theme-color-hint
      color var(--content-meta)
      font-size 0.68rem
      font-weight 500
      letter-spacing 0.02em
      white-space nowrap

    .accent-group
      position relative
      padding 0.7rem
      border 1px solid var(--line-color)
      border-radius 0.85rem
      background var(--card-bg)
      cursor pointer
      transition border-color 160ms ease, box-shadow 220ms ease, background-color 220ms ease

      &:hover
        border-color var(--signal-line)

      &:focus-visible
        outline 2px solid var(--primary)
        outline-offset 2px

      &.active
        border-color var(--primary)
        background var(--signal-soft)
        box-shadow inset 0 0 0 1px var(--signal-soft), 0 0 1.1rem var(--signal-soft)

    .accent-group__label
      display flex
      align-items center
      gap 0.4rem
      margin-bottom 0.55rem
      color var(--content-meta)
      font-size 0.78rem
      font-weight 700

    .accent-options
      display grid
      grid-template-columns repeat(2, minmax(0, 1fr))
      gap 0.5rem

    .accent-option
      position relative
      display flex
      min-width 0
      min-height 2.65rem
      align-items center
      gap 0.5rem
      padding 0.4rem 0.55rem
      border 1px solid transparent
      border-radius 0.7rem
      color var(--content-meta)
      background var(--btn-plain-bg-hover)
      transition border-color 160ms ease, box-shadow 160ms ease, background-color 160ms ease, color 160ms ease

      &:hover
        color var(--btn-content)
        border-color var(--primary)

      &:focus-visible
        outline 2px solid var(--primary)
        outline-offset 2px

      &.active
        color var(--btn-content)
        border-color var(--primary)
        background var(--btn-regular-bg)
        box-shadow inset 0 0 0 1px var(--signal-soft), 0 0 1rem var(--signal-soft)

    .accent-option__swatch
      width 1.35rem
      height 1.35rem
      flex 0 0 auto
      border 1px solid rgba(255, 255, 255, 0.55)
      border-radius 0.45rem
      box-shadow 0 0.12rem 0.45rem rgba(15, 23, 42, 0.18)

    .accent-option__check
      margin-left auto
      opacity 0
      transform scale(0.7)
      transition opacity 160ms ease, transform 160ms ease

      &.visible
        opacity 1
        transform scale(1)

    .accent-group[data-mode="light"] .accent-option[data-preset="blue"] .accent-option__swatch
      background linear-gradient(135deg, #f2f8ff 12%, #68a8f7 100%)

    .accent-group[data-mode="light"] .accent-option[data-preset="gold"] .accent-option__swatch
      background linear-gradient(135deg, #ffffa8 8%, #efd52a 100%)

    .accent-group[data-mode="dark"] .accent-option[data-preset="blue"] .accent-option__swatch
      background linear-gradient(135deg, #101b2b 15%, #64c4ff 100%)

    .accent-group[data-mode="dark"] .accent-option[data-preset="gold"] .accent-option__swatch
      background linear-gradient(135deg, #28290c 12%, #ffe45a 100%)


    .wave-switch
      display inline-flex
      width 2.75rem
      height 1.5rem
      align-items center
      border-radius 999px
      padding 0.1875rem
      background var(--btn-regular-bg)
      transition background-color 180ms ease

      span
        width 1.125rem
        height 1.125rem
        border-radius 999px
        background var(--card-bg)
        box-shadow 0 1px 4px rgba(0, 0, 0, 0.18)
        transform translateX(0)
        transition transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)

      &.enabled
        background var(--primary)

        span
          transform translateX(1.25rem)

    .avatar-particles-setting:disabled
      cursor not-allowed
      opacity 0.65

    .avatar-particles-setting:focus-visible
      outline 2px solid var(--primary)
      outline-offset 2px

    @media (prefers-reduced-motion: reduce)
      .accent-option,
      .accent-option__check,
      .wave-switch,
      .wave-switch span
        transition none
    :global(html body #navbar #display-setting#display-setting)
      background var(--card-bg) !important
      backdrop-filter none !important
      -webkit-backdrop-filter none !important
</style>
