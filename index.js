const PREFIX = 'scrollkeep:';
const INPUTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];

/** Identifies the current history entry, or the URL in older browsers. */
const entry = () => globalThis.navigation?.currentEntry?.key ?? location.pathname + location.search;

/** Saves the scroll position of a page or panel and restores it on return. */
export function keepScroll({
  key = location.pathname + '|' + entry(),
  target = window,
  attribute = 'data-scroll-key',
  getState,
  restore,
  timeout = 3000,
} = {}) {
  const isPage = target === window;
  const box = isPage ? document.scrollingElement : target;
  const name = PREFIX + key;
  const startedAt = entry();
  const edge = () => (isPage ? 0 : box.getBoundingClientRect().top);
  const items = () => (isPage ? document : box).querySelectorAll(`[${attribute}]`);

  let stopped = false;
  let restoring = true;
  let timer;

  function save() {
    clearTimeout(timer);
    timer = undefined;
    // After a route change the scroll position belongs to another page.
    if (stopped || restoring || entry() !== startedAt) return;
    const top = edge();
    const data = { top: box.scrollTop, state: getState?.() };
    for (const el of items()) {
      const rect = el.getBoundingClientRect();
      if (rect.height && rect.bottom > top) {
        data.item = el.getAttribute(attribute);
        data.offset = rect.top - top;
        break;
      }
    }
    try { sessionStorage.setItem(name, JSON.stringify(data)); } catch { /* storage full or blocked */ }
  }

  function read() {
    try { return JSON.parse(sessionStorage.getItem(name)); } catch { return null; }
  }

  const find = (id) => [...items()].find((el) => el.getAttribute(attribute) === id);

  /** Scrolls to the saved place. Returns true once it is reached. */
  function jump(saved, el) {
    let goal = saved.top;
    if (el) {
      goal = box.scrollTop + el.getBoundingClientRect().top - edge() - saved.offset;
    }
    goal = Math.max(0, goal);
    box.scrollTo({ top: goal, behavior: 'instant' });
    return Math.abs(box.scrollTop - goal) < 2;
  }

  async function run() {
    const saved = read();
    if (!saved) return false;
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    for (const type of INPUTS) addEventListener(type, cancel, { capture: true, passive: true });
    try {
      await restore?.(saved.state);
      const end = performance.now() + timeout;
      while (!cancelled && !stopped) {
        const el = find(saved.item);
        const late = performance.now() > end;
        // A shorter list may not scroll far enough, so finding the item is enough when late.
        if ((el || late || saved.item === undefined) && jump(saved, el)) return !!el || saved.item === undefined;
        if (late) return !!el;
        await new Promise((done) => setTimeout(done, 16));
      }
      return false;
    } finally {
      for (const type of INPUTS) removeEventListener(type, cancel, { capture: true });
    }
  }

  const onScroll = () => { timer ??= setTimeout(save, 100); };
  const browserMode = history.scrollRestoration;
  if (isPage) history.scrollRestoration = 'manual';
  target.addEventListener('scroll', onScroll, { passive: true });
  addEventListener('click', save, true);
  addEventListener('pagehide', save);

  return {
    /** Resolves to true when the saved place was reached. */
    restored: run().finally(() => { restoring = false; }),
    save,
    forget() {
      clearTimeout(timer);
      timer = undefined;
      try { sessionStorage.removeItem(name); } catch { /* storage blocked */ }
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      target.removeEventListener('scroll', onScroll);
      removeEventListener('click', save, true);
      removeEventListener('pagehide', save);
      if (isPage) history.scrollRestoration = browserMode;
    },
  };
}
