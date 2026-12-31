"""Run with python -B -m unittest discover -s scripts -p test_subset_fonts.py."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from subset_fonts import ArticleTextParser, HanaleiTextParser, article_characters


class FontTextTests(unittest.TestCase):
    def test_only_rendered_prose_and_inline_text(self):
        parser = ArticleTextParser()
        parser.feed("""
            <p>导航</p>
            <div class="custom-md markdown-content">
              <h2>标题</h2><p>中文<br>Ａ<span>词</span><code>码</code>
              <a class="article-post-card">卡</a><strong>粗</strong>末</p>
              <ul><li>列<p>表</p></li></ul>
              <section data-footnotes><p>注</p></section>
              <div class="article-chat"><p>聊</p></div>
              <script type="application/json">{"key":"密"}</script>
            </div><p>评论</p>
        """)
        self.assertEqual(parser.characters - {" "}, set("中文Ａ词末列表"))

    def test_composition_respects_text_boundaries(self):
        for parser, classes in [(ArticleTextParser(), "custom-md markdown-content"),
                                (HanaleiTextParser(), "font-hanalei")]:
            parser.feed(f'<div class="{classes}"><p>u\u0301\u3000a</p><p>\u0301</p></div>')
            self.assertIn("ú", parser.characters)
            self.assertNotIn("á", parser.characters)
            self.assertIn("\u3000", parser.characters)

    def test_production_never_collects_unpublished_sources_or_cache(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            src = root / "src/content/posts"
            src.mkdir(parents=True)
            (src / "draft.md").write_text("---\ndraft: true\n---\n稿", encoding="utf-8")
            (src / "secret.md").write_text("---\nencrypted: true\n---\n密", encoding="utf-8")
            post = root / "dist/posts/example"
            post.mkdir(parents=True)
            (post / "index.html").write_text(
                '<div class="markdown-content custom-md"><p>开</p></div>', encoding="utf-8")
            public, count = article_characters(root, False)
            self.assertEqual(count, 1)
            self.assertIn("开", public)
            self.assertTrue(public.isdisjoint("稿密"))
            preview, _ = article_characters(root, True)
            self.assertIn("稿", preview)
            self.assertNotIn("密", preview)
