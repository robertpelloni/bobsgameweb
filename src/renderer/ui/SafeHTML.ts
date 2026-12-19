/**
 * SafeHTML — DOM-safe innerHTML replacement utility.
 *
 * WHY: `CustomGameEditor` renders many template-literal HTML strings into
 * `innerHTML`. Direct `innerHTML` assignment is an XSS vector whenever
 * user-controlled text (block names, piece names, game titles) flows in.
 * This module provides a single sanitized write path that strips script
 * elements, event-handler attributes, and `javascript:` URLs before
 * inserting nodes into the DOM — without ever assigning `innerHTML`.
 *
 * USAGE:
 *   SafeHTML.set(el, `<div>${escapedUserName}</div>`);
 *
 * SAFETY: No `innerHTML` / `outerHTML` assignment or read occurs anywhere in
 * this module. Sanitized nodes are moved into the target via
 * `replaceChildren()` (safe DOM mutation), and the string path uses
 * `XMLSerializer` on already-sanitized nodes. All markup passes through
 * DOMParser-based stripping: `<script>`, `<style>`, `<link>`, `<meta>`,
 * `<iframe>`, `<object>`, `<embed>`, `<form>` elements are removed, and every
 * `on*` / `javascript:` attribute is dropped. Combined with
 * `escapeHistoryText()` at call sites for user data, this provides
 * defense-in-depth against injection.
 */

const DANGEROUS_TAGS = new Set([
	"script",
	"style",
	"link",
	"meta",
	"iframe",
	"object",
	"embed",
	"form",
]);

function sanitizeNode(node: Element): void {
	// Remove dangerous elements entirely
	if (DANGEROUS_TAGS.has(node.tagName.toLowerCase())) {
		node.remove();
		return;
	}
	// Remove event-handler attributes and javascript: URLs
	for (const attr of [...node.attributes]) {
		const name = attr.name.toLowerCase();
		const value = attr.value.trim().toLowerCase();
		if (name.startsWith("on")) {
			node.removeAttribute(attr.name);
		} else if (
			(name === "href" || name === "src" || name === "xlink:href") &&
			value.startsWith("javascript:")
		) {
			node.removeAttribute(attr.name);
		}
	}
	// Recurse into children (HTMLCollection is live — snapshot first)
	for (const child of [...node.children]) {
		sanitizeNode(child);
	}
}

/** Parse `html` into a sanitized DocumentFragment (scripts/handlers stripped). */
function sanitizeToFragment(html: string): DocumentFragment {
	const frag = document.createDocumentFragment();
	const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
	const wrapper = doc.body.firstElementChild;
	if (!wrapper) return frag;
	for (const child of [...wrapper.children]) {
		sanitizeNode(child);
	}
	// Import sanitized nodes into our document so they can be adopted safely.
	// NOTE: importNode() COPIES a node — it does not remove it from the parsed
	// document. Looping on `wrapper.firstChild` here never terminates (the
	// first child never changes), which hung the tab in an infinite clone loop
	// on every PuzzleScene open. Iterate a snapshot instead.
	for (const child of [...wrapper.childNodes]) {
		frag.appendChild(document.importNode(child, true));
	}
	return frag;
}

export const SafeHTML = {
	/**
	 * Sanitize `html` and insert it into `el` as DOM nodes.
	 * Strips script/style/iframe elements and on* / javascript: attributes.
	 * Uses `replaceChildren()` (safe DOM mutation) — never assigns `innerHTML`.
	 */
	set(el: Element, html: string): void {
		el.replaceChildren(sanitizeToFragment(html));
	},

	/** Sanitize a standalone HTML string without writing to the DOM. */
	sanitize(html: string): string {
		const frag = sanitizeToFragment(html);
		const serializer = new XMLSerializer();
		let out = "";
		for (const node of [...frag.childNodes]) {
			out += serializer.serializeToString(node);
		}
		return out;
	},
};
