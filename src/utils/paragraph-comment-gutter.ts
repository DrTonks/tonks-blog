// Only prose directly in the Markdown root or its heading sections shares the
// article's right gutter. Quotes, lists and dialogue have their own layout.
export function watchParagraphCommentGutter(map: HTMLElement, signal: AbortSignal) {
  const prose = map.closest<HTMLElement>('.custom-md');
  const card = prose?.closest<HTMLElement>('#post-container');
  if (!prose || !card) return;

  const buttons = Array.from(prose.querySelectorAll<HTMLButtonElement>('p[data-comment-block]:not([style], [class]) > .ac-paragraph-button')).filter(button => {
    let container = button.parentElement?.parentElement;
    while (container?.matches('section:not([class])')) container = container.parentElement;
    if (container !== prose) return false;
    // A hard break authored at the end is intentional, even on a wide screen.
    let tail = button.previousSibling;
    while (tail?.nodeType === Node.TEXT_NODE && !tail.textContent?.trim()) tail = tail.previousSibling;
    return !(tail instanceof HTMLBRElement);
  });
  if (!buttons.length) return;

  let frame = 0;
  function schedule() {
    if (frame || signal.aborted) return;
    frame = requestAnimationFrame(layout);
  }
  function layout() {
    frame = 0;
    // Restore natural wrapping first, then batch geometry reads before applying
    // any placements. Resizing back must also restore an ordinary inline button.
    for (const button of buttons) button.classList.remove('ac-in-gutter');
    const rightEdge = Math.min(card!.getBoundingClientRect().right, document.documentElement.clientWidth);
    const text = document.createRange();
    const orphans = buttons.filter(button => {
      const paragraph = button.parentElement!;
      const box = paragraph.getBoundingClientRect();
      const control = button.getBoundingClientRect();
      // Keep the complete control and its 5px keyboard focus outline on the card.
      if (!control.width || box.right + control.width + 5 > rightEdge) return false;
      text.selectNodeContents(paragraph);
      text.setEndBefore(button);
      const words = text.getBoundingClientRect();
      return words.width > 0 && control.top >= words.bottom;
    });
    for (const button of orphans) button.classList.add('ac-in-gutter');
  }

  // Moving buttons changes height. Only width changes require another pass.
  const widths = new Map<Element, number>();
  const observer = new ResizeObserver(entries => {
    for (const {target, contentRect} of entries) {
      if (widths.get(target) !== contentRect.width) {
        widths.set(target, contentRect.width);
        schedule();
      }
    }
  });
  observer.observe(prose);
  observer.observe(card);
  document.fonts.addEventListener('loadingdone', schedule, {signal});
  signal.addEventListener('abort', () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  }, {once: true});
  schedule();
  return schedule;
}
