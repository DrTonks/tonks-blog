import type { ImageMetadata } from "astro";

// Match extension case variants while keeping each import keyed by its actual filename.
export const feedImages = import.meta.glob<{ default: ImageMetadata }>([
	"/src/content/**/*.[jJ][pP][gG]",
	"/src/content/**/*.[jJ][pP][eE][gG]",
	"/src/content/**/*.[pP][nN][gG]",
	"/src/content/**/*.[gG][iI][fF]",
	"/src/content/**/*.[wW][eE][bB][pP]",
]);
