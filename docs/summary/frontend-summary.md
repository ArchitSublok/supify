# Supify — Frontend Engineering & React Complete Summary

A comprehensive, self-contained frontend and React reference guide for **Supify** (paired with [../frontend-architecture.md](../frontend-architecture.md)). Every section pairs **spoken-ready 3–4 sentence definitions**, **side-by-side comparison tables**, **deep internal mechanics**, **syntax patterns**, **common pitfalls**, and **direct Supify codebase anchors**.

---

## 1. HTML5, Semantic Markup & Web Accessibility (WAI-ARIA)

### 1.1 Semantic HTML5 & The Accessibility Tree
- **Definition:** Semantic HTML means choosing tags by the **meaning and structural role** of content (`<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<aside>`, `<dl>`, `<dialog>`) rather than visual styling. Browsers parse HTML into two parallel trees: the **DOM Tree** (for rendering) and the **Accessibility Tree** (exposed to screen readers and assistive technologies). Semantic landmarks populate the Accessibility Tree automatically, improve SEO indexing, and give built-in keyboard navigation for free.
- **Web Accessibility (WAI-ARIA) — Definition:** **WAI-ARIA** (*Accessible Rich Internet Applications*) provides attributes (`role`, `aria-*`) that enrich custom React widgets when native HTML alone cannot express dynamic UI state (such as whether a dropdown menu is expanded or which tab is active). **First Rule of ARIA:** Always prefer a native HTML element (`<button>`, `<input>`, `<dialog>`) over a custom `<div>` with ARIA bolted on.

### 1.2 Semantic `<button>` vs `<div onClick>` & Native `<dialog>` vs Custom Modal
| Feature | Native `<button>` | `<div onClick>` (Anti-pattern) |
| --- | --- | --- |
| Keyboard Focus (`Tab`) | Automatic (`tabIndex=0` built-in) | Skipped by keyboard unless `tabIndex={0}` added |
| Keyboard Activation | Fires `onClick` on both **`Enter` and `Space`** | Does nothing on keyboard unless `onKeyDown` written |
| Disabled Behavior | `disabled` blocks clicks, focus, and form submit | Must manually block clicks & style state |
| Screen Reader Role | Announced automatically as `"button"` | Announced as generic group unless `role="button"` added |

| Aspect | Native `<dialog>` (`showModal()`) | Custom React `<Modal>` (`role="dialog"`) |
| --- | --- | --- |
| Top-Layer Rendering | Browser `#top-layer` (immune to parent `z-index`/`overflow`) | Fixed overlay (`fixed inset-0 z-50`) or React Portal |
| Escape & Backdrop | Native `cancel` event on `Escape` + `::backdrop` pseudo-element | Manual `keydown` listener + backdrop `div` click handler |
| Where in Supify | Unsaved-changes blocker in [WorkspaceLayout.jsx](../../src/features/supplier-onboarding/ui/WorkspaceLayout.jsx#L34) | Reusable modal in [Modal.jsx](../../src/shared/ui/Modal.jsx) (Auth, Evidence, Queue) |

- **Essential ARIA Bindings in Supify:**
  - **Forms ([FormField.jsx](../../src/shared/ui/FormField.jsx)):** `<label htmlFor={id}>`, `aria-invalid={Boolean(error)}`, `aria-describedby` pointing to hint/error IDs.
  - **Tabs ([Tabs.jsx](../../src/shared/ui/Tabs.jsx)):** `role="tablist"` → `role="tab"` + `aria-selected` + roving `tabIndex={selected ? 0 : -1}` → `role="tabpanel"`.
  - **Dropdown ([Dropdown.jsx](../../src/shared/ui/Dropdown.jsx)):** `aria-haspopup="menu"`, `aria-expanded={open}`, `role="menu"`, `role="menuitem"`.
  - **Live Regions ([Toast.jsx](../../src/shared/ui/Toast.jsx)):** `role="status"` (`aria-live="polite"` — waits to speak) vs `role="alert"` (`aria-live="assertive"` — interrupts immediately for errors).

---

## 2. CSS3, Box Model, Layout Engines & Responsive Design

### 2.1 Box Model, Reflow vs Repaint & Rendering Pipeline
- **Box Model — Definition:** Every element is a rectangular box of four layers: **Content → Padding → Border → Margin**. Under legacy `box-sizing: content-box`, adding padding or border expands the element beyond its declared `width`; setting `box-sizing: border-box` (Tailwind's reset) includes padding and border *inside* `width` and `height`.
- **Browser Rendering Pipeline:** **DOM + CSSOM → Render Tree → Layout (Reflow) → Paint (Repaint) → Composite**.
  - **Reflow (Layout):** Recalculating geometry/positions (`width`, `height`, `top`, `margin`) — expensive because moving one element shifts neighbors.
  - **Repaint:** Redrawing pixels (`color`, `background-color`, `box-shadow`) without geometry change.
  - **GPU Compositing:** Animating `transform` and `opacity` skips both Reflow and Repaint, running smoothly at 60fps on the GPU.

### 2.2 Flexbox vs CSS Grid & CSS Positioning Comparison
| Dimension | CSS Flexbox (`display: flex`) | CSS Grid (`display: grid`) |
| --- | --- | --- |
| **Dimensionality** | **1-Dimensional (1D)** — either a row *or* a column | **2-Dimensional (2D)** — rows *and* columns simultaneously |
| **Design Philosophy** | **Content-first** — item sizes drive space distribution | **Layout-first** — explicit tracks define structure items fit into |
| **Alignment Across Rows** | Wrapped rows align independently (cannot line up columns easily) | Items lock strictly into shared row & column tracks |
| **Best Use Cases in Supify** | Navbar (`Header.jsx`), filter pills, card footers, button groups | 3-column supplier grid (`SearchScreen.jsx`), 12-col profile split |

| `position` Value | In Normal Document Flow? | Positioned Relative To | Supify Example |
| --- | --- | --- | --- |
| `static` | Yes (default) | Normal block/inline flow (`top`/`z-index` ignored) | Standard paragraphs & cards |
| `relative` | Yes (keeps its space) | Its own normal position; anchors `absolute` children | Search input wrapper, Dropdown container |
| `absolute` | No (removed from flow) | Nearest **non-`static`** positioned ancestor | Search icon inside input, Dropdown menu popover |
| `fixed` | No (removed from flow) | Browser **viewport** (stays put during page scroll) | `Modal.jsx` overlay, `Toast.jsx` (`bottom-6 right-6`) |
| `sticky` | Yes, until threshold hit | Nearest scrolling ancestor (`top-0` / `left-0`) | `Header.jsx` top bar, sticky first column in `ComparisonScreen` |

- **Mobile-First & CSS Perf ([styles.css](../../src/app/styles.css)):** Base styles target phones (`320px+`), scaling up via `min-width` media queries (`sm:`, `md:`, `lg:`, `xl:`). `.cv-auto { content-visibility: auto; contain-intrinsic-size: 360px; }` skips offscreen card layout/paint; `@media (prefers-reduced-motion: reduce)` disables floating animations.

---

## 3. JavaScript Deep Dive (ES6+ & Runtime Internals)

### 3.1 Execution Context, Scope, Hoisting & Temporal Dead Zone (TDZ)
- **Execution Context — Definition:** Every script or function call creates an Execution Context on the **Call Stack** in two phases: (1) **Creation Phase** — allocates memory for variables/functions, builds the lexical scope chain, and determines `this`; (2) **Execution Phase** — runs code line by line synchronously.
- **Hoisting & TDZ — Definition:** During the Creation Phase, function declarations are stored in memory *with their full body*, `var` declarations are initialized to `undefined`, and `let`/`const` declarations are registered in memory **uninitialized** — placing them in the **Temporal Dead Zone (TDZ)** from the opening `{` of their block until their declaration line is executed (accessing them in the TDZ throws `ReferenceError`).

| Feature | `var` | `let` | `const` |
| --- | --- | --- | --- |
| **Scope** | Function-scoped | Block-scoped (`{ ... }`) | Block-scoped (`{ ... }`) |
| **Hoisting Behavior** | Hoisted as `undefined` | Hoisted into **TDZ** (`ReferenceError`) | Hoisted into **TDZ** (`ReferenceError`) |
| **Reassignment / Redeclare** | Both allowed | Reassign: Yes · Redeclare: No | Reassign: **No** *(object properties still mutable!)* |
| **Global `window` Property** | Attaches to `window.x` (in scripts) | Does NOT pollute `window` | Does NOT pollute `window` |

### 3.2 Types, Memory, Coercion & Equality Comparisons
- **7 Primitives (Stack/Value, Immutable):** `string`, `number`, `boolean`, `undefined`, `null`, `symbol`, `bigint`.
- **Reference Types (Heap Pointer, Mutable):** `Object`, `Array`, `Function`, `Map`, `Set`, `Date`, `RegExp`, `Promise`.
- **8 Falsy Values:** `false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, `NaN`. *(Trap: `[]` and `{}` are **truthy**!)*

| Comparison / Operator | Coerces Types? | Edge Cases (`NaN`, `0`, `null`/`undefined`) | When to Use |
| --- | --- | --- | --- |
| `a == b` (Loose) | **Yes** | `'5' == 5` (`true`), `0 == false` (`true`), `null == undefined` (`true`) | Avoid in modern code |
| `a === b` (Strict) | **No** | `NaN === NaN` (`false`), `+0 === -0` (`true`) | Default equality check everywhere |
| `Object.is(a, b)` | **No** | `Object.is(NaN, NaN)` (`true`), `Object.is(+0, -0)` (`false`) | Used internally by React `useState` & `useEffect` deps |
| `a \|\| b` (Logical OR) | Checks truthiness | Falls back on `0`, `""`, `false` (bugs on numeric `0`!) | Only when empty string / `0` should also fallback |
| `a ?? b` (Nullish) | Checks nullish only | Falls back **ONLY** on `null` or `undefined` (`0 ?? 10` → `0`) | Safe default values (`serverScore ?? '—'`) |

### 3.3 Functions, `this`, Closures & Shallow vs Deep Copy
| Feature | Regular Function (`function fn() {}`) | Arrow Function (`const fn = () => {}`) |
| --- | --- | --- |
| **`this` Binding** | **Dynamic** — depends on *how* it's called (`obj.fn()`, `call/apply/bind`, `new`) | **Lexical** — inherits `this` permanently from outer scope |
| **Hoisting** | Full declaration hoisted (callable before line) | Follows `const`/`let` TDZ (cannot call before line) |
| **`arguments` Object** | Has implicit `arguments` array-like object | No `arguments` — use rest params `(...args) => {}` |
| **Constructor (`new`)** | Callable with `new Fn()`, has `.prototype` | Throws `TypeError` with `new`, no `.prototype` |

- **Closures — Definition:** A closure is formed whenever an inner function retains live access to variables in its outer function's lexical scope **even after the outer function has returned**. Closures enable data privacy (module-level `suppliersPromise` cache in [supplierRepository.js](../../src/shared/api/supplierRepository.js)), factory functions, debouncing, and React hooks.
  - **Stale Closure Trap:** An effect or timer callback created during render #1 captures render #1's `state` variable; if it never re-binds (e.g., `useEffect(..., [])`), it reads old state forever unless you pass a functional updater `setState(prev => ...)` or read a live `useRef`.

| Copy Technique | Depth | Handles Nested Objects? | Limitations / Gotchas |
| --- | --- | --- | --- |
| `{ ...obj }` / `[...arr]` / `Object.assign` | **Shallow** | **No** — nested objects share memory pointers | Fast & standard for flat React state updates |
| `JSON.parse(JSON.stringify(obj))` | **Deep** | Yes | Drops functions, `undefined`, `Symbol`; turns `Date` into string; throws on circular refs |
| `structuredClone(obj)` | **Deep** | **Yes** (native modern browser/Node API) | Preserves `Date`, `Map`, `Set`, circular refs; throws only on functions/DOM nodes |

### 3.4 Array Pipelines & ES6+ Collections (`Map`/`Set` vs `Object`/`Array`)
| Array Method | Mutates Original? | Return Value | Typical React Usage |
| --- | --- | --- | --- |
| `forEach(fn)` | No *(unless `fn` mutates)* | `undefined` (cannot chain or return JSX!) | Side effects / logging (never inside JSX `{}`) |
| `map(fn)` | **No** | New array of **same length** with transformed items | Rendering JSX lists (`suppliers.map(...)`), updating one item by ID |
| `filter(fn)` | **No** | New array of **matching subset** (`0..N` items) | Deleting an item (`tasks.filter(t => t.id !== id)`), search faceting |
| `reduce(fn, init)` | **No** | Single accumulated value (number, object, grouped map) | Summing pillar scores, indexing arrays by ID |
| `sort(fn)` vs `toSorted(fn)` | **`sort` MUTATES!** (`toSorted` does not) | Sorted array | Always copy first: `[...rows].sort(...)`! |

| Comparison | `Map` vs Plain `Object` | `Set` vs `Array` |
| --- | --- | --- |
| **Key / Value Rules** | `Map` allows **any type** as key; `Object` forces string/Symbol keys | `Set` enforces **unique values** automatically; `Array` allows duplicates |
| **Lookup / Size** | `map.size` is `O(1)`; safe from `Object.prototype` collisions | `set.has(x)` is **`O(1)` hash lookup** vs `arr.includes(x)` **`O(n)` scan** |
| **Supify Usage** | `countryCache = new Map()` ([externalRegistryClient.js](../../src/shared/api/externalRegistryClient.js)), `insertedSuppliersByKey = new Map()` | `selectedIds = new Set(...)` ([ComparisonScreen.jsx](../../src/features/comparison/ui/ComparisonScreen.jsx)) |

### 3.5 ES Modules (ESM) vs CommonJS (CJS)
| Feature | ES Modules (`import` / `export`) | CommonJS (`require` / `module.exports`) |
| --- | --- | --- |
| **Evaluation** | **Static** imports parsed at compile time (asynchronous loading) | **Dynamic** runtime calls (synchronous loading) |
| **Tree-Shaking** | **Yes** — Vite/Rollup strips unused named exports from prod bundle | **No** — dynamic `require()` prevents reliable static dead-code removal |
| **Bindings** | Live read-only bindings | Shallow value/reference copy at `require` time |

### 3.6 Event Loop, Microtasks vs Macrotasks & Promise Combinators
- **Event Loop — Definition:** JavaScript runs synchronously on a single **Call Stack** while browser **Web APIs** run timers and `fetch` I/O concurrently in background threads. Once the Call Stack empties, the Event Loop **first drains every single item in the Microtask Queue** (`Promise.then/catch/finally`, `await` resumptions, `queueMicrotask`) to completion before picking **one** item from the **Macrotask Queue** (`setTimeout`, `setInterval`, DOM click/input events), followed by browser repaint.

| Combinator | Resolves When | Rejects When | Best Use Case |
| --- | --- | --- | --- |
| `Promise.all([...])` | **All** promises fulfill (`[v1, v2]`) | **Any one** rejects (fails fast immediately) | Parallel required data (`[loadTasks(), loadSuppliers()]`) |
| `Promise.allSettled([...])` | **All** finish (returns `{ status, value\|reason }` array) | **Never rejects** | Partial-data dashboards where 1 widget failing shouldn't kill others |
| `Promise.race([...])` | **First** promise settles (fulfills) | **First** promise settles (rejects) | Racing a `fetch` against a timeout rejection |
| `Promise.any([...])` | **First** promise **fulfills** | **All** promises reject (`AggregateError`) | Trying fastest mirror / fallback API endpoint |

### 3.7 DOM Event Propagation & Browser Web Storage
- **Event Flow:** **Capturing** (`window → target`, `{ capture: true }`) → **Target** → **Bubbling** (`target → window`, default).
  - `e.target` = deepest child element actually clicked · `e.currentTarget` = element whose listener is currently running.
  - `e.preventDefault()` = cancels default browser action (form page reload) · `e.stopPropagation()` = stops bubbling upward.

| Storage Mechanism | Capacity | Lifetime | Sent With HTTP Requests? | Security & Use Case |
| --- | --- | --- | --- | --- |
| `localStorage` | ~5–10 MB | **Permanent** until cleared | No (client JS only) | Drafts, Zustand persisted checklist, shortlist (readable by JS/XSS) |
| `sessionStorage` | ~5 MB | **Current tab only** (wiped on tab close) | No (client JS only) | Single-tab temporary wizard state |
| `Cookies` | ~4 KB | Configurable `Expires` / `Max-Age` | **Yes, automatically on every request** | Server sessions (`HttpOnly` hides cookie from JS XSS; `SameSite` blocks CSRF) |

---

## 4. React Complete Master Guide (Core to Advanced Internals)

### 4.1 React Philosophy, Imperative vs Declarative & Library vs Framework
- **Definition:** React is a **declarative, component-based JavaScript UI library** created around the principle **`UI = f(state)`**. Instead of writing fragile imperative DOM instructions (`createElement`, `appendChild`, manually toggling classes when data changes), you declare what the UI tree should look like for any state snapshot, and React reconciles the DOM efficiently. Because React focuses solely on the view/component layer (a **library**, unlike opinionated full frameworks like Angular), we compose our own focused architecture with **React Router 6** (routing), **Zustand + Context** (state), and **Vite** (build tool).

| Paradigm | Imperative UI (Vanilla DOM / jQuery) | Declarative UI (React) |
| --- | --- | --- |
| **Mental Model** | Tell browser *how* to mutate DOM step-by-step | Describe *what* UI looks like for current state |
| **State Sync Bugs** | High — easy to forget updating 1 of 4 badges when data changes | Low — single state update automatically re-renders every dependent badge |
| **Code Example** | `btn.disabled = true; btn.textContent = 'Saving...'` | `<button disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>` |

### 4.2 Real DOM vs Virtual DOM vs Shadow DOM
| Concept | Real DOM | Virtual DOM (React) | Shadow DOM (Web Components) |
| --- | --- | --- | --- |
| **What It Is** | Browser's live C++-backed HTML document tree | Lightweight in-memory JS object tree (`ReactElement`s) | Browser encapsulation API attaching isolated hidden DOM to an element |
| **Purpose** | Renders actual pixels & handles layout/events | Batches & diffs updates (`O(n)`) to minimize expensive Real DOM writes | **Style & markup scoping** (e.g., inside `<video>` or `<input type="date">`) |
| **Performance** | Direct unbatched mutations trigger costly reflows | Cheap to recreate in JS memory on every render | Not a diffing optimization — strictly CSS/DOM isolation |

### 4.3 JSX Rules, React Elements vs Components vs Fiber, Reconciliation & Keys
- **JSX Under the Hood & Key Rules:**
  1. Compiles via Vite/Babel to `_jsx(type, props)` / `React.createElement(...)` returning plain JS objects (`{ type: 'h1', props: { children: 'Supify' } }`). *(Modern React 17–19 JSX Transform injects `_jsx` automatically — no `import React from 'react'` required!)*
  2. Must return a **single root element** (use Fragment `<>...</>` to avoid extra wrapper `<div>`s).
  3. Attributes use camelCase (`className`, `htmlFor`, `tabIndex`, `onClick`, `strokeWidth`).
  4. `{ ... }` accepts **JS expressions** (variables, ternaries `a ? b : c`, `.map()`), **NOT statements** (`if`, `for`, `switch`).
  5. **Automatic XSS Protection:** JSX escapes all string values rendered inside `{userInput}` before inserting into the DOM, preventing script injection unless you explicitly opt into `dangerouslySetInnerHTML`.

- **Reconciliation & React Fiber — Definition:**
  When state updates, React's **Reconciliation** algorithm compares the new Virtual DOM against the previous tree in **`O(n)`** time using two assumptions: (1) two elements of different types (`<div>` vs `<section>`, or `<TabA>` vs `<TabB>`) produce completely different trees — React **destroys the old subtree and state** and mounts from scratch; (2) sibling lists match elements across renders using the **`key` prop**.
  - **Stack Reconciler (Old) vs Fiber Reconciler (React 16–19):** Old React reconciled the whole tree synchronously in one unbreakable recursive call, freezing animations/typing on large trees. **Fiber** represents each component as a linked-list node (`child`, `sibling`, `return`) holding two trees (`current` on screen vs `workInProgress` in memory), letting React **pause, abort, or prioritize** rendering slices before committing to the DOM in one atomic **Commit Phase**.

- **Why Array Index as `key` Breaks & The `key`-Reset Trick:**
  - If item `0` is deleted or prepended in a list keyed by `key={index}`, index `0` now points to a *different* item, but React thinks `key=0` is the same component instance — keeping stale local input text/checked state on the wrong row! Always use stable domain IDs (`key={supplier.id}`).
  - **Intentional State Reset:** Passing `<OnboardingStep key={step} />` tells React to treat a new `key` as a brand-new instance, resetting local state cleanly without `useEffect`!

- **`<StrictMode>` ([main.jsx](../../src/main.jsx)):** Development-only tool that **double-invokes component render bodies, reducers, and `useState` initializers** (to prove purity) and runs **`mount → cleanup → mount` on every `useEffect`** (to catch missing `AbortController` / `removeEventListener` cleanups). Zero runtime cost in `vite build`.

### 4.4 Functional vs Class Components, Props vs State & SyntheticEvents
| Aspect | Functional Components (Modern Standard) | Class Components (Legacy + ErrorBoundary) |
| --- | --- | --- |
| **Syntax & `this`** | Plain JS function `(props) => JSX`; **no `this` keyword bugs** | `class Comp extends React.Component`; requires `this.props` & method binding |
| **State & Lifecycle** | Composable **Hooks** (`useState`, `useEffect`, custom hooks) | Single `this.state` object + split lifecycle methods (`componentDidMount`, etc.) |
| **Logic Reuse** | Clean **Custom Hooks** (`useDebounce`, `useInfiniteScroll`) | Clunky Higher-Order Components (HOCs) or Render Props wrapper hell |
| **Only Remaining Use** | Used for 99.9% of components in Supify | **`ErrorBoundary`** (`getDerivedStateFromError` / `componentDidCatch`) |

| Aspect | **Props** (`properties`) | **State** (`useState` / `useReducer`) |
| --- | --- | --- |
| **Ownership** | Owned and passed **down by parent** | Owned and encapsulated **inside the component** |
| **Mutability** | **Read-only (immutable)** to the receiving component | Updated exclusively via state setter / `dispatch` |
| **Purpose** | Configure child appearance & pass event callbacks upward | Track dynamic data that changes over time from user/network actions |
| **Triggers Re-render?** | Re-renders when parent passes new prop values | Calling `setState` schedules a re-render of the owner & its subtree |

| Sharing Pattern | Prop Drilling | Component Composition (`children`) | Context API / Zustand |
| --- | --- | --- | --- |
| **How It Works** | Thread props manually through 3–5 middle components | Parent renders child JSX directly and passes as `children` / slot prop | Any deep descendant subscribes directly without middleman props |
| **Best When** | 1–2 levels deep (explicit & easy to trace) | Layout wrappers (`<Modal>`, `<ProtectedRoute>`) that don't care what's inside | True cross-app state (Active User Role, Auth Session, Workspace Draft) |

- **React `SyntheticEvent` System — Definition:** React wraps native browser events in a cross-browser **`SyntheticEvent`** object and attaches **one single delegated event listener per event type at `#root`** (`createRoot(document.getElementById('root'))`) rather than attaching thousands of listeners to individual DOM nodes, reducing memory footprint.
- **Portals (`createPortal`) & React 19 `ref`:** `createPortal(jsx, document.body)` renders a modal/tooltip outside a parent container's CSS `overflow: hidden` or `transform` stacking context while **preserving React event bubbling and Context** through the React tree! *(React 19 addition: `ref` can now be accepted directly as a normal function prop without needing `React.forwardRef`!)*

### 4.5 Complete Hooks Master Guide & Class Lifecycle Mapping

| Class Lifecycle Goal | Modern Functional Hook Equivalent |
| --- | --- |
| `constructor` (initial state) | `const [val, setVal] = useState(() => init())` |
| `componentDidMount` (run once on mount) | `useEffect(() => { ... }, [])` |
| `componentDidUpdate` (run when `x` changes) | `useEffect(() => { ... }, [x])` |
| `componentWillUnmount` (cleanup) | `useEffect(() => { return () => cleanup() }, [])` |
| `shouldComponentUpdate` / `PureComponent` | `export const Card = React.memo(function Card(props) { ... })` |
| `getDerivedStateFromError` + `componentDidCatch` | Still a **Class Component** ([ErrorBoundary.jsx](../../src/shared/ui/ErrorBoundary.jsx)) |

#### 3-Way Comparison: Normal `let` Variable vs `useState` vs `useRef`
| Question | Local `let count = 0` | `const [count, setCount] = useState(0)` | `const countRef = useRef(0)` |
| --- | --- | --- | --- |
| **Survives Re-renders?** | **No** — resets to `0` every render! | **Yes** — stored on Fiber node | **Yes** — same `{ current }` object every render |
| **Triggers Re-render on Change?** | No | **Yes** (schedules render & batches) | **No** — silent synchronous mutation |
| **When Updated Value Is Visible** | Immediate, then lost | On the **next render** (snapshot per render) | Immediately via `countRef.current` |
| **Use Case in Supify** | Derived values during render (`const visible = ...`) | UI data (`suppliers`, `loading`, `searchInput`) | DOM nodes (`dialog`), timer IDs (`toastTimer`), `submitLock` |

#### `useState` vs `useReducer` Comparison
| Criterion | `useState` | `useReducer` |
| --- | --- | --- |
| **Best For** | Independent simple primitives/booleans/arrays (`open`, `page`, `query`) | Coupled multi-field state with complex transitions & race guards |
| **Update Logic Location** | Inside event handlers inside the component | Extracted into a **pure, standalone reducer function** |
| **Unit Testing** | Requires mounting component or `renderHook` | Call `workspaceReducer(state, action)` directly in plain JS tests! |
| **Supify Example** | `SearchScreen.jsx` (`searchInput`, `loading`) | [workspaceReducer.js](../../src/features/supplier-onboarding/model/workspaceReducer.js) (load/save/upload/submit state machine) |

#### `useEffect` vs `useLayoutEffect` Comparison & Dependency Matrix
| Aspect | `useEffect(fn, deps)` | `useLayoutEffect(fn, deps)` |
| --- | --- | --- |
| **When It Runs** | **Asynchronously AFTER** browser paints pixels on screen | **Synchronously BEFORE** browser paints (right after DOM commit) |
| **Blocks Visual Paint?** | **No** — keeps UI snappy | **Yes** — heavy logic delays frame paint |
| **When to Use** | 99% of effects: API `fetch`, event listeners, `IntersectionObserver`, timers | Measuring DOM (`getBoundingClientRect`) & repositioning tooltips before flicker |

- **`useEffect` Dependency Array Rules & Cleanup Timeline:**
  - `useEffect(fn)` (no array) → runs after **every** render.
  - `useEffect(fn, [])` → runs once after initial mount; cleanup runs once on unmount.
  - `useEffect(fn, [a, b])` → runs on mount + whenever `Object.is(prevA, a)` or `Object.is(prevB, b)` is `false`. **Exact timeline on `[a]` change:** Render new JSX → Commit DOM → Paint → **Run PREVIOUS render's cleanup function** → **Run NEW render's effect function**.
  - **2 Cases Where You Must NOT Use `useEffect`:**
    1. **Transforming/Deriving Data for Render:** Don't `useEffect(() => setFiltered(list.filter(...)), [list, q])` — causes a wasted extra render pass! Compute `const filtered = useMemo(...)` or inline during render.
    2. **Handling User Events:** Put `POST` / toast / navigation logic directly inside `onSubmit` / `onClick`, not inside a `useEffect` watching a boolean flag!

- **Custom Hooks & Why the 2 Rules of Hooks Exist:**
  - Custom hooks (`useDebounce`, `useInfiniteScroll`, `useDraftAutosave`, `useSupplierWorkspace`) extract reusable **stateful logic**. **Vital distinction:** Two components calling `useDebounce()` do **NOT** share state — each component gets its own isolated hook memory!
  - **Why hooks can NEVER be inside `if`, `for`, or early `return`s:** React Fiber doesn't store hooks by variable name — it stores an **array/linked-list of hook slots per component indexed strictly by call order** (`Slot 0`, `Slot 1`, `Slot 2`). Skipping Slot 1 inside `if (loading) return` makes Slot 2 read Slot 1's state on the next render and crashes React!

### 4.6 Re-renders, Memoization Trio & Code Splitting Comparisons

#### `React.memo` vs `useMemo` vs `useCallback`
| Feature | `React.memo(Component)` | `useMemo(() => compute(), [deps])` | `useCallback(fn, [deps])` |
| --- | --- | --- | --- |
| **What Type Is It?** | Higher-Order Component (wraps a component definition) | React Hook called inside a component | React Hook called inside a component |
| **What It Caches** | **Rendered component subtree** (skips child re-render if props match) | **Computed return value / object reference** | **Function reference itself** (`useMemo(() => fn, deps)`) |
| **Why Needed Together** | Alone, fails if parent passes fresh `() => {}` prop every render | Keeps derived arrays (`filteredSuppliers`) & Context `value` stable | Stabilizes callback props passed into `React.memo` children or `useEffect` |
| **Supify Anchor** | `SupplierCard`, `ClaimRow`, `TrustBand`, `TrustScoreCard` | `ComparisonScreen.jsx`, `UserRoleContext.jsx`, `WorkspaceContext.jsx` | `showToast`, `handleNavigate`, `handlePrefetch` in `App.jsx` |

#### Code-Splitting Strategies Comparison
| Strategy | Syntax | When Downloaded | Supify Example & Gzip Size |
| --- | --- | --- | --- |
| **Eager Static Import** | `import { Header } from './Header'` | Immediately in initial `index.js` entry bundle | App shell (`Header`, `Modal`, `Toast`, `ErrorBoundary` — `~13.2 kB`) |
| **Route-Level `React.lazy`** | `const Page = lazy(() => import('./Page'))` + `<Suspense>` | When user navigates to that route (or hovers link via prefetch!) | `LandingScreen` (`~2.9 kB`), `SearchScreen` (`~5.0 kB`), `VerificationDashboard` (`~6.2 kB`) |
| **Event-Level Dynamic `import()`** | `const { fn } = await import('./pdf')` inside `onClick` | **Only** at the exact moment user clicks the button | `downloadVerificationPDF.js` (`~2.2 kB`) on **Download PDF** click |
| **Vendor Chunking** | `manualChunks` in [vite.config.js](../../vite.config.js) | Cached long-term separately from app code edits | `react-vendor` (`~81.2 kB`), `supabase-vendor` (`~56.8 kB`), `state` (`~1.3 kB`) |

---

## 5. React Router 6 & Client-Side Navigation Comparisons

| Aspect | SPA (Client-Side Routing — React Router) | MPA (Traditional Server-Side Routing) |
| --- | --- | --- |
| **Navigation Mechanism** | Intercepts click → `history.pushState` → swaps matched React component | Full browser HTTP request → server returns complete new HTML document |
| **Speed & UX** | Instant transitions, zero white flash, persistent header/scroll/caches | Full page reload on every click; loses client memory state |
| **Initial Load & Hosting** | Needs code splitting (`React.lazy`) + CDN SPA rewrite (`vercel.json`) | Server handles each URL path natively |

| Router Type | How It Works | When to Use |
| --- | --- | --- |
| `createBrowserRouter` + `<RouterProvider>` | **Data Router** using clean HTML5 History URLs (`/search`) | **Used in Supify ([main.jsx](../../src/main.jsx))** — required for `useBlocker`! |
| `<BrowserRouter>` | Classic component wrapper using HTML5 History URLs | Simple SPAs that don't use data-router APIs / `useBlocker` |
| `HashRouter` | Uses URL hash (`/#/search`) — never hits server on refresh | Static file hosts where server rewrites (`vercel.json`) cannot be configured |
| `createMemoryRouter` / `<MemoryRouter>` | Keeps URL history purely in JS memory array (`initialEntries`) | **Automated Vitest + RTL integration tests** (`SearchScreen.test.jsx`, `workspace.test.jsx`) |

| Navigation Tool | Type | Difference & Supify Usage |
| --- | --- | --- |
| `<a href="/search">` | Native HTML | Triggers **full browser page reload** (destroys SPA state — use only for external URLs!) |
| `<Link to="/search">` | Router Component | Renders accessible `<a>` but intercepts click for instant client-side SPA transition |
| `<NavLink to="/search">` | Router Component | Like `<Link>`, plus exposes `({ isActive })` callback & `aria-current="page"` (`Header.jsx`) |
| `useNavigate()` | Imperative Hook | Programmatic navigation inside callbacks/effects (`navigate('/search', { replace: true })`) |
| `<Navigate to="..." replace />` | Declarative Component | Redirects immediately when rendered (`onboarding` → `onboarding/organisation` in `App.jsx`) |

| URL Hook | What Part of `/suppliers/kalyani?claim=gst&tab=run` It Reads | Supify Usage |
| --- | --- | --- |
| `useParams()` | Dynamic path segments (`{ supplierId: 'kalyani' }`) | `SupplierProfile.jsx`, `OnboardingStep.jsx`, `VerificationTaskDetail.jsx` |
| `useSearchParams()` | Query string (`searchParams.get('claim')` → `'gst'`, plus setter!) | Shareable filters, sort, page, view mode, active tab, comparison `?ids=` |
| `useLocation()` | Full location object (`pathname`, `search`, `hash`, `state`) | Scroll-to-top on pathname change & active nav matching in `App.jsx` |

---

## 6. State Management & Form Engineering Comparisons

### 6.1 Context API vs Zustand vs Redux Toolkit
| Criterion | React Context API | Zustand (Used in Supify) | Redux Toolkit (RTK) |
| --- | --- | --- | --- |
| **Bundle Cost** | **0 kB** (built into React) | **~1.2 kB gzip** | ~11–14 kB gzip |
| **Provider Wrapper Needed?** | **Yes** (`<UserRoleProvider>`, `<WorkspaceProvider>`) | **No** — import hook anywhere directly! | Yes (`<Provider store={store}>`) |
| **Re-render Granularity** | **Coarse** — changing Context value re-renders *every* consumer | **Fine-grained selectors** (`useTaskStore(s => s.tasks)`) — only affected views re-render | Fine-grained (`useSelector`) |
| **Persistence / Middleware** | Manual `localStorage` sync in provider | Built-in `persist(..., { name })` 1-liner ([taskStore.js](../../src/features/supplier-onboarding/model/taskStore.js)) | Requires `redux-persist` setup |
| **Best Fit in Supify** | Auth/Role session & scoped multi-step onboarding reducer | Cross-page persistent checklist CRUD | Large multi-team enterprise apps needing Redux DevTools time-travel & RTK Query |

### 6.2 Controlled vs Uncontrolled Form Inputs Comparison
| Aspect | Controlled Input (`value` + `onChange`) | Uncontrolled Input (`defaultValue` + `useRef`) |
| --- | --- | --- |
| **Source of Truth** | **React State** drives the DOM input on every keystroke | **Real DOM node** holds value; read on submit via `ref.current.value` |
| **Capabilities** | Live per-keystroke validation, error clearing, formatting, instant autosave | Simpler for non-validated one-shot forms; **mandatory for `<input type="file">`** |
| **Supify Usage** | All 10 onboarding fields ([OnboardingStep.jsx](../../src/features/supplier-onboarding/ui/OnboardingStep.jsx)), Search input, Task editor | Evidence file picker (`event.target.files` in `OnboardingStep.jsx`) |

---

## 7. Interactive UI Patterns: Debounce vs Throttle & Pagination vs Infinite Scroll

| Aspect | **Debouncing** (`useDebounce.js`) | **Throttling** |
| --- | --- | --- |
| **Core Guarantee** | Waits until rapid events **pause for `N` ms**, then fires **once** | Fires **at most once every `N` ms** continuously during rapid events |
| **Timer Mechanism** | Every new event calls `clearTimeout(prev)` and restarts the timer | Ignores incoming events while cooldown flag/timer is active |
| **Best Use Case** | Search bar typing (`SearchScreen.jsx` — 250 ms), form autosave (`useDraftAutosave.js` — 500 ms) | Window resize/scroll progress bars, mouse-move drag tracking |

| Criterion | **Page Pagination** (`Pagination.jsx`) | **Infinite Scroll** (`useInfiniteScroll.js`) | **List Virtualization** (Windowing) |
| --- | --- | --- | --- |
| **DOM Node Count** | Constant (`pageSize = 6` cards in DOM) | Grows as user scrolls (`6 → 12 → 18...`) | Constant (~10 visible rows even for 50,000 items) |
| **URL & Footer UX** | Shareable `?page=2`, predictable orientation, footer always reachable | Seamless browsing feed; uses async `IntersectionObserver` on bottom sentinel | Best for 1,000+ dense log/table rows |
| **Supify Support** | Default `?view=pages` on `SearchScreen.jsx` | Toggleable `?view=stream` on `SearchScreen` + `ReviewQueueTable.jsx` | Approximated zero-cost via CSS `content-visibility: auto` (`.cv-auto`) |

---

## 8. REST APIs, `fetch` vs `axios`, HTTP Methods & Supabase BaaS

### 8.1 `fetch` vs `axios` & HTTP Write Methods Comparison
| Feature | Native `fetch()` + Our `httpClient.js` | `axios` Library |
| --- | --- | --- |
| **Bundle Weight** | **0 kB** native browser Web API | ~14 kB extra dependency |
| **HTTP 404 / 500 Behavior** | **Resolves normally!** Must check `if (!response.ok) throw new HttpError(...)` | Automatically rejects Promise on any status outside `2xx` |
| **JSON Parsing** | Explicit `await response.json()` | Automatic `response.data` |
| **Cancellation & Timeout** | Standard `AbortController` (`signal`) + `setTimeout(() => controller.abort(), 8000)` | Uses `AbortController` / `timeout` config |
| **Retry Strategy in Supify** | Exponential backoff (`300ms * 2^(attempt-1)`) on `5xx`/timeout/network; **never retries `4xx`** | Requires `axios-retry` plugin |

| HTTP Method | Purpose | Idempotent? *(Calling 5x == Calling 1x?)* | Safe? *(Read-only?)* |
| --- | --- | --- | --- |
| `GET` | Fetch resource / collection | **Yes** | **Yes** |
| `POST` | Create new resource / trigger action | **No** (creates duplicates unless using an `idempotencyKey`, as in `submitWorkspace`!) | No |
| `PUT` | Replace **entire** resource at known ID | **Yes** | No |
| `PATCH` | Partially update specific fields only | Usually Yes | No |
| `DELETE` | Remove resource at ID | **Yes** (resource remains deleted) | No |

### 8.2 Optimistic UI vs Non-Optimistic UI & Our 3 Live External Services
- **Optimistic vs Non-Optimistic Updates:** Optimistic UI updates local state immediately before server confirmation for harmless reversible actions (toggling buyer shortlist); **Non-Optimistic UI** waits strictly for database confirmation on high-trust mutations (verifier issuing an attestation — never show a fake "Verified" badge before the ledger confirms!).
- **Live Backend & Third-Party APIs in Supify:**
  1. **Supabase (Postgres + Auth + RLS)** ([supabaseClient.js](../../src/shared/api/supabaseClient.js)): Live cloud Postgres storing `suppliers`, `verification_tasks`, `verification_decisions`, and `profiles`. Uses JWT Email/Password authentication (`SIGNUP_ROLES` restricted to `buyer`/`supplier` so users cannot self-escalate to `verifier`) and **Row-Level Security (RLS)** SQL policies so database permissions enforce role checks (`42501`) — making the public `VITE_SUPABASE_PUBLISHABLE_KEY` safe in browser code.
  2. **GLEIF LEI Corporate Registry API** (`api.gleif.org`): Real corporate entity lookup in `ExternalRegistryPanel.jsx` demonstrating `pending_external`, `matched`/`no_match`, and `provider_unavailable` + Retry.
  3. **REST Countries API** (`restcountries.com`): Real jurisdiction/currency/timezone enrichment in `SupplierProfile.jsx` with `Map` caching and wire-to-domain normalization.

---

## 9. Testing: Vitest/Jest & React Testing Library Comparisons

### 9.1 Test Types, RTL Query Matrix & `userEvent` vs `fireEvent`
| Test Layer | Scope & Speed | What It Verifies in Supify (`9 suites · 51/51 passing`) |
| --- | --- | --- |
| **Unit Tests** | Single pure function/reducer/hook (~5–50 ms) | `httpClient.test.js` (retry/404/abort, `useDebounce`), `workspace.test.js` (validation, reducer, Zustand CRUD), `downloadVerificationPDF.test.js` (PDF layout & escaping) |
| **Component / UI & A11y** | Isolated component in `jsdom` (~100–500 ms) | `primitives.test.jsx` (`Modal` Escape/ARIA, `Tabs` Arrow keys, `Dropdown`, `Pagination`, `Toast`), `adapter.test.jsx` (`TrustBand`, `ClaimRow`) |
| **Integration Tests** | Full routed page + Context + mocked API (~300–1000 ms) | `SearchScreen.test.jsx`, `VerificationDashboard.test.jsx`, `workspace.test.jsx`, `supplierRepository.supabase.test.jsx` (Supabase idempotency, RLS `42501`, UI regressions) |

| RTL Query Prefix | Synchronous or Async? | If Element Not Found | Exact Use Case |
| --- | --- | --- | --- |
| `screen.getBy*` | **Synchronous** | **Throws error** immediately | Assert element **is already rendered** right now |
| `screen.queryBy*` | **Synchronous** | Returns **`null`** (no throw) | Assert element **is NOT in the DOM** (`expect(screen.queryByRole('dialog')).not.toBeInTheDocument()`) |
| `await screen.findBy*` | **Asynchronous** (Promise, retries ~1000 ms) | Rejects after timeout | Wait for element appearing after **`fetch`, `React.lazy`, or async state update** |

- **RTL Query Priority (Best → Last Resort):** `getByRole` (proves accessibility!) → `getByLabelText` (form inputs) → `getByPlaceholderText` → `getByText` → `getByTestId` (last resort when no semantic role exists).
- **`userEvent.setup()` vs `fireEvent`:** `fireEvent.click(el)` dispatches one artificial DOM event even on unfocusable/disabled nodes; `await user.click(el)` / `await user.keyboard('{Escape}')` simulates the complete real user browser event pipeline (hover, pointerdown, focus, keydown, input, keyup).

---

## 10. Production Build, Environment Variables, Vercel Deployment & Supify Anchors

### 10.1 Vite Dev Server vs Production Build (`vite` vs `vite build`)
| Stage | `npm run dev` (Vite Dev Server) | `npm run build` (Production Bundle in `dist/`) |
| --- | --- | --- |
| **Module Serving** | Serves native **unbundled ES Modules** on demand + instant HMR | Bundles, **tree-shakes**, minifies, and splits chunks via Rollup/Rolldown |
| **Caching** | Pre-bundles `node_modules` locally | Emits **content-hashed filenames** (`SearchScreen-CUEAu558.js`) for immutable CDN caching |
| **CSS & Env Vars** | Injects CSS dynamically; reads `.env.local` on the fly | Purges unused Tailwind classes (`~7.5 kB` gzip) & **statically inlines** `import.meta.env.VITE_*` |

- **Critical Vite Env Inlining Rule:**
  During `vite build`, Vite performs **static AST string replacement** of exact `import.meta.env.VITE_*` tokens — it does **not** ship a dynamic `import.meta.env` object at runtime! Writing `const raw = import.meta.env; raw.VITE_SUPABASE_URL` fails static replacement and becomes `undefined` in production. Always read `import.meta.env.VITE_SUPABASE_URL` directly ([env.js](../../src/shared/config/env.js)), and **never** put private server secrets in `VITE_*` variables.
- **Vercel SPA Fallback Rewrite ([vercel.json](../../vercel.json)):** `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }` ensures direct navigation or browser refresh on `/search` or `/suppliers/kalyani-textiles` serves `index.html` (`200 OK`) instead of a CDN `404`.

### 10.2 Quick Supify Project & Team Ownership Card
- **Live Production URL:** `https://supify-b2b.vercel.app`
- **Tested 5-Component Verifier Dashboard (`src/features/verification-dashboard/ui/`):** `VerificationDashboard` + `TrustScoreCard` + `VerificationStepper` + `ExternalRegistryPanel` (GLEIF LEI) + `ReviewQueueTable` (Modal + Infinite Scroll).
- **4-Member Ownership:**
  - **Tanish Singla:** `App.jsx` (`React.lazy`, Suspense, hover prefetch, Toast), `SearchScreen` (debounce, pagination, infinite scroll, URL state), `SupplierProfile` + REST Countries API, `httpClient`, `externalRegistryClient`, `env.js`, `shared/ui/*`, `shared/hooks/*`, `vite.config.js`, Vercel deployment, 5 test suites.
  - **Vishal:** `supplier-onboarding/*` (`WorkspaceLayout`, `WorkspaceDashboard`, `OnboardingStep`, `PortfolioScreen`), `WorkspaceContext` (`useReducer`), `useDraftAutosave`, `taskStore` (Zustand `persist` CRUD), Supabase Postgres/Auth/RLS integration & React audit hardening (PR #18 & PR #19), workspace & Supabase tests.
  - **Archit Sublok:** `VerificationDashboard` 5-component set, `downloadVerificationPDF.js` client-side `%PDF-1.4` generator + PDF unit tests.
  - **Parth Dhingra:** `ComparisonScreen` side-by-side matrix (`?ids=`, `Set`, `useMemo`), `SupplierCard` (`React.memo`, `<TrustBand />`), responsive `Header` & mobile drawer.
- **Key Configuration Spots:** Debounce `250` ms → [SearchScreen.jsx#L35](../../src/features/discovery/ui/SearchScreen.jsx#L35) · Page size `6` → [SearchScreen.jsx#L10](../../src/features/discovery/ui/SearchScreen.jsx#L10) · HTTP timeout `8000` ms & retries → [httpClient.js#L21](../../src/shared/api/httpClient.js#L21).
