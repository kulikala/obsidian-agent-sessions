import { readFile } from "node:fs/promises";

/**
 * `@xterm/addon-webgl` draws each glyph into its texture atlas after setting
 * `ctx.font = `${fontStyle} ${fontWeight} ${size}px ${family}``, where `fontStyle` is `""` for
 * upright text, so the string starts with a space. Chromium 150 (Electron 43, from Obsidian's
 * 1.15.1 installer) rejects a canvas font string with leading whitespace and keeps the previous
 * font, the default `10px sans-serif`: upright glyphs come out far smaller than their cells.
 * Trimming the string fixes it; upstream (0.18.0, and 0.19.0 still) has no fix.
 */
const ATLAS_FONT = /(this\._tmpCtx\.font=)(`\$\{\w+\} \$\{\w+\} [^`]*`)/g;

/** The addon's source with the atlas font string trimmed. Throws unless it is found exactly once,
 * so that an addon update that moves or fixes the line stops the build instead of passing silently.
 * @param {string} source
 * @returns {string}
 */
export function trimAtlasFont(source) {
	const found = source.match(ATLAS_FONT)?.length ?? 0;
	if (found !== 1) {
		throw new Error(`xterm-font-fix: expected one atlas font assignment in @xterm/addon-webgl, found ${found}`);
	}
	return source.replace(ATLAS_FONT, "$1$2.trim()");
}

/** esbuild plugin applying `trimAtlasFont` to the addon's bundle as it is loaded. */
export const xtermFontFix = {
	name: "xterm-font-fix",
	setup(build) {
		build.onLoad({ filter: /[\\/]@xterm[\\/]addon-webgl[\\/]lib[\\/]addon-webgl\.js$/ }, async (args) => ({
			contents: trimAtlasFont(await readFile(args.path, "utf8")),
			loader: "js",
		}));
	},
};
