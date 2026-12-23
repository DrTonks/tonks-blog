import test from "node:test";
import assert from "node:assert/strict";
import { h } from "hastscript";
import media from "../src/plugins/rehype-article-media.mjs";
const transform = (node) => {
	const tree = { type: "root", children: [node] };
	media()(tree);
	return tree.children[0];
};
test("standalone images get optional escaped text captions, inline images stay inline", () => {
	const figure = transform(
		h("p", [h("img", { src: "/x.png", title: "<b>caption</b>" })]),
	);
	assert.equal(figure.tagName, "figure");
	assert.equal(figure.children[1].children[0].type, "text");
	assert.equal(figure.children[1].children[0].value, "<b>caption</b>");
	assert.equal(
		transform(h("p", [h("img", { src: "/x.png", title: "  " })])).children
			.length,
		1,
	);
	assert.equal(
		transform(h("p", ["text ", h("img", { src: "/x.png" })])).tagName,
		"p",
	);
});
test("spoiler block has a native warning toggle and a single readable copy without scripts", () => {
	const node = transform(
		h("spoiler", { warning: "warning" }, [h("ul", [h("li", "secret")])]),
	);
	assert.equal(node.tagName, "div");
	const [trigger, label, content] = node.children;
	assert.equal(trigger.tagName, "button");
	assert.equal(label.tagName, "label");
	assert.equal(label.children[0].properties.type, "checkbox");
	assert.match(label.children[1].value, /warning/);
	assert.equal(content.tagName, "div");
	assert.equal(content.properties.inert, undefined);
	assert.equal(content.children[0].tagName, "ul");
	assert.equal(node.properties["data-warning"], "warning");
});
test("inline spoiler uses phrasing elements", () => {
	const node = transform(h("spoiler-inline", "secret"));
	assert.equal(node.tagName, "span");
	assert.equal(node.children[1].tagName, "label");
	assert.equal(node.children[2].tagName, "span");
});
test("audio is wrapped only once and never autoplays", () => {
	const node = transform(h("audio", { src: "/audio/test.mp3", title: "test" }));
	assert.equal(node.tagName, "figure");
	assert.equal(node.children[1].tagName, "audio");
	assert.equal(node.children[1].properties.preload, "none");
	assert.equal(node.children[1].properties.autoplay, undefined);
});
test("audio rejects executable or ambiguous source URLs", () => {
	for (const src of [
		"javascript:alert(1)",
		"data:text/html,hi",
		"//evil.test/audio",
		"relative.mp3",
	])
		assert.throws(() => transform(h("audio", { src })));
});

test("fold and quotation attributes remain text and preserve nested Markdown", () => {
 const fold = transform(h("fold", {summary: '<img src=x onerror=alert(1)>', open:'false'}, [h('p','body')]));
 assert.equal(fold.tagName, 'details');
 assert.equal(fold.properties.open, false);
 assert.equal(fold.children[0].children[0].type, 'text');
 assert.equal(fold.children[1].children[0].tagName, 'p');
 const quote = transform(h('quote', {author:'<script>bad</script>'}, [h('p','quote')]));
 assert.equal(quote.children.at(-1).tagName, 'footer');
 assert.equal(quote.children.at(-1).children[0].type, 'text');
});
