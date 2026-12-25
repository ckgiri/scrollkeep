# scrollkeep

[![npm version](https://img.shields.io/npm/v/scrollkeep)](https://www.npmjs.com/package/scrollkeep)
[![license](https://img.shields.io/npm/l/scrollkeep)](LICENSE)

Someone presses "Load more" four times, opens item 87, then presses Back. The list is short again and item 87 is gone.

scrollkeep saves which item was at the top of the screen. When the person returns, it lets you reload the list and scrolls to that same item, even if a banner or new content has pushed it down.

It has no dependencies and works with any framework.

```bash
npm install scrollkeep
```

## Use it

Give each item a stable id:

```html
<li data-scroll-key="87">...</li>
```

Then start it when the list is on the page:

```js
import { keepScroll } from 'scrollkeep';

const keeper = keepScroll({
  getState: () => ({ pages: loadedPages }),
  restore: ({ pages }) => loadPages(pages),
});
```

`getState` returns whatever you need to rebuild the list. `restore` gets it back on return, and scrolling waits until it finishes. Leave both out if the list is always complete.

### React

```jsx
useEffect(() => {
  const keeper = keepScroll({
    getState: () => ({ pages: pagesRef.current }),
    restore: ({ pages }) => loadPages(pages),
  });
  return () => keeper.stop();
}, []);
```

### A scrolling panel

```js
keepScroll({ target: document.querySelector('#results') });
```

## Options

| Option | Default | Meaning |
|---|---|---|
| `target` | `window` | The page, or an element that scrolls |
| `getState` | none | Returns JSON-safe data for rebuilding the list |
| `restore` | none | Rebuilds the list. May return a promise |
| `attribute` | `data-scroll-key` | Attribute that identifies each item |
| `timeout` | `3000` | Milliseconds to wait for the item to appear |
| `key` | path and history entry | Storage name. Set it when one page has two lists |

`keepScroll` returns:

- `restored`, a promise that is `true` when the saved place was reached
- `save()`, to save the position now
- `forget()`, to delete the saved position
- `stop()`, to remove all listeners

## Good to know

- Opening the list from a normal link starts at the top. Only Back, Forward and reload restore the position. This uses the browser's Navigation API. Browsers without it restore on every visit to the same URL in that tab.
- If the person scrolls, taps or types while the list is reloading, scrollkeep leaves the page where it is.
- If the saved item no longer exists, it scrolls to the old pixel position after `timeout`.
- Positions are kept in `sessionStorage`, so they end with the tab.
- Only vertical scrolling is saved.
- If your router restores scroll too, turn that off for the list page.
- Virtual lists that remove off-screen items may not contain the saved item. They fall back to the pixel position.

## Tests

The tests pass in Edge, Chrome, Firefox and WebKit, the engine Safari uses. Version 1.0.0 was also checked in a Next.js 16 app.

`npm test` uses an installed copy of Edge. Set `BROWSER` to `chrome`, `firefox` or `webkit` for the others. Firefox and WebKit need `npx playwright-core install firefox webkit` first.

## Contributing

Report problems in [issues](https://github.com/ckgiri/scrollkeep/issues). Include the browser, the framework and a small page that shows the problem.

## License

[MIT](LICENSE)
