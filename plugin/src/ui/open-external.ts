// Opens a web page in the system browser, from a row menu or a click on a session.

export function openExternal(url: string): void {
	window.open(url, "_blank");
}
