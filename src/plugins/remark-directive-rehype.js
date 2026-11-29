import { h } from "hastscript";
import { visit } from "unist-util-visit";

function chatPart(tag, properties, children) {
	return { type: "chatPart", data: { hName: tag, hProperties: properties }, children };
}

function renderChat(node) {
	const name = node.attributes?.name?.trim() || "匿名";
	const avatar = node.attributes?.avatar?.trim() || "";
	const side = node.attributes?.side === "right" ? "right" : "left";
	const portrait = [{ type: "text", value: Array.from(name)[0] }];
	// Keep a real Markdown image so Astro can import article-relative files
	// and the Obsidian adapter can resolve them against the open note.
	if (avatar && !/[\\\u0000-\u001f]/.test(avatar) && !avatar.startsWith("//") &&
		(!/^[a-z][\w+.-]*:/i.test(avatar) || /^https?:\/\//i.test(avatar))) {
		portrait.push({
			type: "image", url: avatar, alt: "",
			data: { hProperties: { width: 96, height: 96, loading: "lazy", decoding: "async" } },
		});
	}
	node.data = { hName: "div", hProperties: { className: ["article-chat", `article-chat--${side}`] } };
	node.children = [
		chatPart("span", { className: ["chat-avatar"], ariaHidden: "true" }, portrait),
		chatPart("div", { className: ["chat-message"] }, [
			chatPart("div", { className: ["chat-speaker"] }, [{ type: "text", value: name }]),
			chatPart("div", { className: ["chat-bubble"] }, node.children),
		]),
	];
}

export function parseDirectiveNode() {
	return (tree, { _data }) => {
		visit(tree, (node) => {
			if (node.type === "containerDirective" && node.name === "chat") {
				renderChat(node);
				return;
			}
			if (
				node.type === "containerDirective" ||
				node.type === "leafDirective" ||
				node.type === "textDirective"
			) {
				// biome-ignore lint/suspicious/noAssignInExpressions: <check later>
				const data = node.data || (node.data = {});
				node.attributes = node.attributes || {};
				if (
					node.children.length > 0 &&
					node.children[0].data &&
					node.children[0].data.directiveLabel
				) {
					// Add a flag to the node to indicate that it has a directive label
					node.attributes["has-directive-label"] = true;
				}
				const name = node.name === "spoiler" && node.type === "textDirective" ? "spoiler-inline" : node.name;
				const hast = h(name, node.attributes);

				data.hName = hast.tagName;
				data.hProperties = hast.properties;
			}
		});
	};
}
