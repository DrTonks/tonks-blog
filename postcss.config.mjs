import postcssImport from 'postcss-import';
import postcssNesting from 'tailwindcss/nesting/index.js';
import tailwindcss from 'tailwindcss';

// Resolve scoped component styles and Tailwind utilities at build time.
// The fallback preserves native cursors outside the fine-pointer media query.
const themedCursors = {
  postcssPlugin: 'tonks-cursors',
  Declaration: {
    cursor(decl) {
      if (/^(pointer|grab|grabbing)$/.test(decl.value)) {
        decl.value = `var(--tonks-${decl.value}, ${decl.value})`
      }
    },
  },
};

export default {
  plugins: [postcssImport(), postcssNesting(), tailwindcss(), themedCursors],
};
