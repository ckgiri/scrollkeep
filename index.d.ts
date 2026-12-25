export interface KeepScrollOptions<State = unknown> {
  /** Storage name. Defaults to the path plus the current history entry. */
  key?: string;
  /** The page (`window`) or a scrolling element. Default: `window`. */
  target?: Window | HTMLElement;
  /** Attribute that identifies each list item. Default: `data-scroll-key`. */
  attribute?: string;
  /** Returns what is needed to rebuild the list. Must be JSON-safe. */
  getState?: () => State;
  /** Rebuilds the list before scrolling. */
  restore?: (state: State) => void | Promise<void>;
  /** How long to wait for the saved item, in milliseconds. Default: 3000. */
  timeout?: number;
}

export interface ScrollKeeper {
  /** True when the saved place was reached, false when there was nothing to reach. */
  restored: Promise<boolean>;
  /** Saves the position now. */
  save(): void;
  /** Deletes the saved position. */
  forget(): void;
  /** Removes all listeners. */
  stop(): void;
}

export function keepScroll<State = unknown>(options?: KeepScrollOptions<State>): ScrollKeeper;
