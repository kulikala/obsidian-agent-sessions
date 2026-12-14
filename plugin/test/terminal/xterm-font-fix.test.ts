import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { trimAtlasFont } from "../../xterm-font-fix.mjs";

const require = createRequire(import.meta.url);

describe("trimAtlasFont", () => {
	it("trims the atlas font string of the installed @xterm/addon-webgl", () => {
		const source = readFileSync(require.resolve("@xterm/addon-webgl"), "utf8");
		const out = trimAtlasFont(source);
		const fixed = out.match(/this\._tmpCtx\.font=`[^`]*`\.trim\(\)/g) ?? [];
		expect(fixed).toHaveLength(1);
		expect(out.length).toBe(source.length + ".trim()".length);
	});

	it("trims the whole font string, so upright text has no leading space", () => {
		expect(trimAtlasFont("this._tmpCtx.font=`${s} ${w} ${n}px ${f}`;")).toBe("this._tmpCtx.font=`${s} ${w} ${n}px ${f}`.trim();");
	});

	it("stops the build when the line is missing or repeated", () => {
		expect(() => trimAtlasFont("no atlas here")).toThrow(/found 0/);
		const line = "this._tmpCtx.font=`${s} ${w} ${n}px ${f}`;";
		expect(() => trimAtlasFont(line + line)).toThrow(/found 2/);
	});
});
