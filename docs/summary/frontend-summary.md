# Supify — Frontend Engineering & React Complete Summary

A comprehensive, concept-first frontend and React study guide for **Supify** (paired with [../frontend-architecture.md](../frontend-architecture.md)). Rather than reducing React to quick comparison tables, the React chapters explain **how and why each concept works under the hood**, complete with **mental models, internal execution timelines, concise code patterns, subtle pitfalls, and direct Supify codebase links**.

---

## 1. HTML5, Semantic Markup & Web Accessibility (WAI-ARIA)

### 1.1 Semantic HTML5 & The Accessibility Tree
- **Definition:** Semantic HTML means choosing tags by the **meaning and structural role** of content (`<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<aside>`, `<dl>`, `<dialog>`) rather than visual appearance. Browsers parse HTML into two parallel trees: the **DOM Tree** (for visual rendering) and the **Accessibility Tree** (consumed by screen readers and assistive devices). Semantic landmarks populate the Accessibility Tree automatically, strengthen SEO, and provide built-in keyboard behavior for free.
- **Web Accessibility (WAI-ARIA):** **WAI-ARIA** (*Accessible Rich Internet Applications*) provides attributes (`role`, `aria-*`) that communicate dynamic widget states (expanded menus, active tabs, live notifications, invalid fields) when native HTML elements alone cannot express them.
  - **First Rule of ARIA:** Always prefer a native semantic HTML element (`<button>`, `<input>`, `<select>`, `<dialog>`) over a generic `<div onClick>` with ARIA bolted on. A native `<button>` automatically receives keyboard `Tab` focus (`tabIndex=0`), triggers `onClick` on both **`Enter` and `Space`**, respects `disabled`, and announces itself as a button to screen readers.

### 1.2 Native `<dialog>` & Accessible Widget Contracts in Supify
- **Native `<dialog>` (`showModal()`):** Renders in the browser's `#top-layer` above every `z-index` and `overflow: hidden` container, exposes `::backdrop`, and fires a `cancel` event automatically on `Escape`. Used for the unsaved-changes navigation guard in [WorkspaceLayout.jsx](../../src/features/supplier-onboarding/ui/WorkspaceLayout.jsx#L34).
- **Custom ARIA Widgets in `src/shared/ui/`:**
  - **Forms ([FormField.jsx](../../src/shared/ui/FormField.jsx)):** Programmatically pairs `<label htmlFor={id}>` with `<input id={id}>`, toggles `aria-invalid={Boolean(error)}`, and wires `aria-describedby` to hint and validation error IDs.
  - **Modal ([Modal.jsx](../../src/shared/ui/Modal.jsx)):** Uses `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape` key listener, backdrop click dismissal, and `document.body.style.overflow = 'hidden'` scroll locking.
  - **Tabs ([Tabs.jsx](../../src/shared/ui/Tabs.jsx)):** Implements `role="tablist"` containing `role="tab"` buttons with `aria-selected`, roving `tabIndex={selected ? 0 : -1}`, `ArrowRight`/`ArrowLeft` keyboard cycling, and `role="tabpanel"`.
  - **Dropdown ([Dropdown.jsx](../../src/shared/ui/Dropdown.jsx)):** Uses `aria-haspopup="menu"`, `aria-expanded={open}`, `role="menu"`, `role="menuitem"`, outside-click `mousedown` listener, and `Escape` close.
  - **Toast Live Regions ([Toast.jsx](../../src/shared/ui/Toast.jsx)):** Uses `role="status"` (`aria-live="polite"` — waits for screen reader idle) for info/success notices and `role="alert"` (`aria-live="assertive"` — announces immediately) for errors.

---

## 2. CSS3, Box Model, Layout Engines & Responsive Design

### 2.1 Box Model & The Browser Rendering Pipeline
- **Box Model:** Every element is a rectangular box of four concentric layers: **Content → Padding → Border → Margin**. Under `box-sizing: border-box` (Tailwind's universal reset), declared `width` and `height` include content, padding, and border so adding padding never unexpectedly widens cards or breaks grid tracks.
- **Rendering Pipeline:** **DOM + CSSOM → Render Tree → Layout (Reflow) → Paint (Repaint) → Composite**.
  - **Reflow (Layout):** Recalculating element geometry and coordinates (`width`, `height`, `top`, `margin`) — costly because shifting one box cascades across siblings and children.
  - **Repaint:** Redrawing visual pixels (`color`, `background-color`, `border-color`) when geometry does not move.
  - **GPU Compositing:** Animating `transform` and `opacity` bypasses both Reflow and Repaint on the main thread, running smoothly at 60fps on the GPU.

### 2.2 Flexbox, CSS Grid, Positioning & CSS Performance
- **Flexbox (`display: flex`) vs CSS Grid (`display: grid`):** Flexbox is a **1-dimensional content-first** layout engine (distributing items along either a single row *or* a single column — ideal for navbars in `Header.jsx`, filter chips, and button toolbars). CSS Grid is a **2-dimensional layout-first** engine (aligning items across rows *and* columns simultaneously — ideal for the 3-column supplier card grid in `SearchScreen.jsx` and the 12-column profile split in `SupplierProfile.jsx`).
- **Positioning Modes:** `static` (normal flow), `relative` (stays in flow, anchors `absolute` descendants), `absolute` (removed from flow, positioned relative to nearest non-`static` ancestor — dropdown popovers), `fixed` (pinned to viewport — `Modal.jsx`, `Toast.jsx`), and `sticky` (flows normally until crossing a scroll threshold like `top-0` — `Header.jsx` and sticky comparison column).
- **Mobile-First & Offscreen Paint Optimization ([styles.css](../../src/app/styles.css)):** Base utilities style narrow screens (`320px+`) and layer upward via `min-width` breakpoints (`sm:`, `md:`, `lg:`, `xl:`). Applying `.cv-auto { content-visibility: auto; contain-intrinsic-size: 360px; }` instructs the browser to skip layout and paint work for offscreen supplier cards until scrolled near view.

---

## 3. JavaScript Deep Dive (ES6+ & Runtime Internals)

### 3.1 Execution Context, Hoisting, TDZ & Closures
- **Execution Context & Hoisting:** Every function call pushes an Execution Context onto the **Call Stack** in two phases:
  1. **Creation Phase:** Registers function declarations with their full body, initializes `var` variables to `undefined`, and allocates `let`/`const` **uninitialized** inside the **Temporal Dead Zone (TDZ)** (accessing them before their declaration line throws `ReferenceError`).
  2. **Execution Phase:** Executes statements line by line synchronously.
- **Primitives vs References & Equality:** Primitives (`string`, `number`, `boolean`, `undefined`, `null`, `symbol`, `bigint`) are immutable values; Objects, Arrays, Functions, `Map`, and `Set` are mutable heap references. The **8 falsy values** are `false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, and `NaN` (`[]` and `{}` are **truthy**). Prefer strict `===` (no type coercion) and nullish coalescing `a ?? b` (falls back **only** on `null` or `undefined`, preserving valid `0` or `""`, unlike `a || b`). React internally compares state and hook dependencies with **`Object.is(a, b)`** (where `Object.is(NaN, NaN)` is `true`).
- **Arrow Functions & Lexical `this`:** Regular functions bind `this` dynamically based on *call site* (`obj.fn()`), whereas arrow functions (`() => {}`) have no own `this`, `arguments`, or `prototype`, inheriting `this` lexically from their enclosing scope.
- **Closures:** A closure occurs whenever an inner function retains live access to variables in its outer lexical scope even after the outer function has returned. Closures power private module caches (`suppliersPromise` in [supplierRepository.js](../../src/shared/api/supplierRepository.js)), debounce timers, curried handlers, and every React hook.

### 3.2 Immutability, ES6 Collections, Modules & The Event Loop
- **Shallow vs Deep Copying:** Object/array spread (`{ ...obj }`, `[...arr]`) creates a **shallow copy** (top-level reference is new, nested child objects still share pointers). `structuredClone(obj)` performs a native **deep copy** preserving `Date`, `Map`, `Set`, and circular references (unlike `JSON.parse(JSON.stringify(obj))` which strips `undefined`/functions and stringifies dates).
- **Non-Mutating Array Pipelines & `Map`/`Set`:** React relies on `.map()`, `.filter()`, and `.reduce()` because they return new array references; `.sort()` **mutates in place**, so always copy first (`[...rows].sort(...)` or `rows.toSorted(...)`). `Map` (`countryCache` in [externalRegistryClient.js](../../src/shared/api/externalRegistryClient.js)) offers safe arbitrary-key `O(1)` caching, while `Set` (`selectedIds` in [ComparisonScreen.jsx](../../src/features/comparison/ui/ComparisonScreen.jsx)) guarantees uniqueness and `O(1)` `.has()` lookups.
- **ES Modules (ESM) & Tree-Shaking:** Static `import` / `export` statements can be analyzed at build time before executing code, allowing Vite/Rollup to **tree-shake** (eliminate unused exports from the production bundle) and split dynamic `import()` chunks.
- **Event Loop & Microtask Priority:** JavaScript executes synchronous code on one **Call Stack** while browser **Web APIs** handle timers and network `fetch` off-thread. Every time the Call Stack clears, the Event Loop **completely drains the Microtask Queue** (`Promise.then/catch/finally`, `await` continuations, `queueMicrotask`) before executing **a single Macrotask** (`setTimeout`, `setInterval`, DOM event), followed by rendering/paint if a frame is due.
- **Promise Combinators:** `Promise.all` runs promises concurrently and fails fast if any rejects (used in `getVerificationQueue` to load tasks and suppliers in parallel); `Promise.allSettled` waits for all and never rejects; `Promise.race` settles with the first settled promise; `Promise.any` fulfills with the first fulfilled promise.

---

## 4. React Complete Conceptual Master Guide (Core to Internals)

### 4.1 The React Mental Model: Declarative `UI = f(state)`, Purity & Unidirectional Data Flow
- **Why React Exists (Declarative vs Imperative UI):**
  In imperative DOM programming, *you* manually choreograph every transition: when a filter changes, you must remember to clear old rows, toggle a spinner, disable buttons, insert new nodes, and update result counters. As screens grow, forgetting one transition leaves the DOM out of sync with application data. React replaces manual DOM choreography with a **declarative equation: `UI = f(state)`**. You write pure functions (components) that describe *what the UI should look like right now* for any given state, and React figures out the minimal set of DOM operations required to move from the previous screen to the next.
- **Component Purity:**
  React assumes every component function is **pure during rendering**:
  1. **Same inputs, same output:** Given the same `props`, `state`, and `context`, a component always returns the exact same JSX description.
  2. **No side effects during render:** Rendering must never mutate outer variables, start network requests, write to `localStorage`, or directly manipulate `document.*`. Side effects belong exclusively inside **event handlers** (triggered by user actions) or **`useEffect`** (run after React commits to the DOM).
- **Unidirectional (One-Way) Data Flow:**
  Data in React flows strictly **top-down** from parent to child through immutable `props`. Children cannot silently mutate parent data; instead, a parent passes down an **event callback prop** (`onApprove`, `onChange`), and the child invokes that callback to send *intent* upward. This makes state changes traceable: whenever UI data looks wrong, you simply walk up the component tree until you find the component that owns that state.
- **Separation of `react` and `react-dom/client`:**
  The `react` package knows nothing about browsers or HTML — it only defines components, Elements, Hooks, and Reconciliation logic. `react-dom/client` (`createRoot(document.getElementById('root')).render(...)` in [main.jsx](../../src/main.jsx)) is the host renderer that translates reconciled tree changes into actual browser DOM mutations (just as React Native translates the exact same `react` core into native iOS/Android views).

---

### 4.2 JSX Internals, React Elements vs Components vs Fibers, and Conditional Rendering Pitfalls
- **What JSX Actually Compiles To:**
  Browsers do not understand JSX. During build/dev transform, Vite's `@vitejs/plugin-react` compiles JSX tags into calls to React's **Automatic JSX Runtime** (`react/jsx-runtime`, introduced in React 17+ so files no longer need `import React from 'react'`):
  ```jsx
  // What you write:
  const el = <TrustBand band="verified" label="Verified" />

  // What Vite compiles it into:
  import { jsx as _jsx } from 'react/jsx-runtime'
  const el = _jsx(TrustBand, { band: 'verified', label: 'Verified' })
  ```
  Calling `_jsx(...)` does **not** immediately execute `TrustBand` or create a DOM node! It simply returns a lightweight, immutable plain JavaScript object called a **React Element**:
  ```js
  {
    $$typeof: Symbol.for('react.transitional.element'), // Blocks JSON injection XSS attacks!
    type: TrustBand,   // String ('div') for HTML tags, or Function reference for components
    key: null,
    props: { band: 'verified', label: 'Verified' }
  }
  ```
  *(Security detail: Because JSON payloads from an API cannot contain a native JavaScript `Symbol`, if an attacker tricks a server into returning a raw `{ type: 'script', props: ... }` JSON object into `{userProfile}`, React checks `$$typeof`, sees the missing Symbol, and refuses to render it!)*

- **Three Distinct Entities You Must Never Confuse:**
  1. **Component:** The reusable function blueprint (`function SupplierCard(props) { ... }`).
  2. **React Element:** The disposable plain object (`<SupplierCard supplier={s} />`) created anew on every render describing *what* you want on screen.
  3. **Fiber Node (Internal Instance):** React's persistent internal memory record in the Fiber tree that survives across renders, holding that component instance's Hook linked list, current state, and pointer to the real DOM node (`stateNode`).

- **Essential JSX Rules & The `0` Short-Circuit Trap:**
  - **Single Root & Fragments:** A function can return only one value, so adjacent JSX tags must wrap in a parent element or a **Fragment** (`<>...</>` or `<Fragment key={item.id}>...</Fragment>` when rendering keyless wrapper groups inside `.map()` without polluting CSS Flexbox/Grid layouts with extra `<div>`s).
  - **Expressions Only Inside `{ }`:** Curly braces accept JavaScript **expressions** that evaluate to a value (variables, `a ? b : c`, `items.map(...)`, function calls), never statements (`if`, `for`, `switch`).
  - **The `0` Short-Circuit Bug:** React ignores `false`, `null`, and `undefined` in JSX, **but it renders the number `0` as text!** Writing `{claims.length && <ClaimList />}` prints a stray `"0"` on screen when `claims` is empty because `0 && <ClaimList />` short-circuits to `0`. Always force a boolean (`{claims.length > 0 && <ClaimList />}`) or use a ternary (`{claims.length ? <ClaimList /> : null}`).

---

### 4.3 Virtual DOM, Reconciliation (`O(n)` Heuristics), React Fiber & The Two-Phase Lifecycle
- **Why the Virtual DOM Exists:**
  Recreating real DOM nodes from scratch (`innerHTML = ...`) on every keystroke destroys input focus, text selection, scroll position, and CSS animations while triggering full-page layout recalculations. The **Virtual DOM** lets your code write *as if* it regenerates the entire UI from scratch on every state update, while React diffs the lightweight in-memory React Element tree against the previous render and patches **only the exact DOM attributes or text nodes that actually changed**.

- **How Reconciliation Diffs Trees in `O(n)` Instead of `O(n^3)`:**
  General tree-edit-distance algorithms take cubic `O(n^3)` time (1,000 elements = 1 billion operations). React achieves linear **`O(n)`** diffing using two pragmatic heuristics:
  1. **Different Element `type` Tears Down the Entire Subtree:**
     Whenever a node's `type` changes at the same position — e.g., `<div>` to `<section>`, or `<LoginView />` to `<SignupView />` — React does **not** waste time comparing children. It **unmounts the old subtree completely** (running every child `useEffect` cleanup and destroying all child state and DOM nodes) and mounts the new tree fresh.
     - *Critical Nested-Component Anti-Pattern:* Never declare a component function *inside* another component (`function Parent() { function Row() { ... } return <Row /> }`). Every time `Parent` re-renders, JavaScript allocates a brand-new `Row` function memory address (`prevRow !== nextRow`). React sees a "different component type" every single render, destroying and remounting `Row` and making `<input>` elements lose cursor focus on every keystroke!
  2. **Keys Identify Stable Sibling Instances Across Lists:**
     Without `key`, inserting a new supplier at the top of a 50-item array shifts index `0 → 1`, `1 → 2`, forcing React to mutate all 50 rows and binding old local state at index `0` to the wrong supplier! With a stable domain `key={supplier.id}`, React matches existing Fiber nodes by key, moves/inserts the single new DOM node, and preserves every sibling's state intact.
     - *Intentional State Reset via `key`:* Changing a component's `key` on purpose (`<OnboardingStep key={stepId} />`) forces React to discard the old Fiber instance and mount a clean one — the cleanest idiomatic way in React to reset complex local form/widget state when switching items without writing fragile `useEffect` reset code!

- **React Fiber Architecture & Double Buffering:**
  Prior to React 16, the "Stack Reconciler" traversed the component tree recursively on the JavaScript call stack in one unbreakable synchronous block, dropping frames if a tree took 40 ms to render. **React Fiber** re-architected every component node into a singly linked-list node with three pointers (`child`, `sibling`, `return` to parent) and maintains **two Fiber trees in memory simultaneously** (double buffering):
  - **`current` tree:** Matches what is currently painted on the user's screen.
  - **`workInProgress` tree:** Built incrementally in memory during an update. Because traversal is an iterative loop over linked nodes rather than deep call-stack recursion, React's concurrent scheduler can pause between fibers to let the browser handle urgent keystrokes, abort an outdated render if newer state arrives, and swap `current` to `workInProgress` only when ready.

- **The Two Phases of Every React Update:**
  1. **Phase 1 — Render Phase (Pure & Interruptible):** React invokes component functions whose state/props/context changed, runs `useMemo` calculations, constructs the `workInProgress` Fiber tree, diffs against `current`, and marks Fibers with effect flags (`Placement`, `Update`, `Deletion`, `PassiveEffect`). **Zero real DOM changes happen here.**
  2. **Phase 2 — Commit Phase (Synchronous & Atomic):** React walks the flagged Fiber list and applies all real DOM insertions, attribute updates, and deletions in **one atomic uninterrupted pass** so the user never sees torn/partial UI. Still before the browser paints, React attaches updated `ref.current` pointers and runs `useLayoutEffect` cleanups and callbacks synchronously. Finally, the browser paints the frame to screen, and React asynchronously flushes all queued `useEffect` cleanups and callbacks.

---

### 4.4 Props, Composition (`children`), Lifting State Up & Thinking in React
- **Immutability of Props:**
  Props are a read-only snapshot handed down by the parent for *this* render. Never mutate `props.supplier.name = 'X'`; mutating objects in place corrupts parent data without scheduling a re-render, leaving the UI stale.
- **Component Composition (`children` & Slot Props) Over Deep Prop Drilling:**
  When an intermediate layout component doesn't actually use a piece of data — it only passes it down 4 layers — avoid prop drilling by using **containment composition**. Pass already-rendered child JSX via `children` (as in `<Modal>{children}</Modal>` in [Modal.jsx](../../src/shared/ui/Modal.jsx) and `<ProtectedRoute>{children}</ProtectedRoute>` in [ProtectedRoute.jsx](../../src/app/ProtectedRoute.jsx)) or named slot props (`header={<TrustBand ... />}`).
  - *Hidden Performance Superpower of `{children}`:* If a wrapper component (`<ScrollTracker>{children}</ScrollTracker>`) updates its own internal `scrollY` state, React re-renders `ScrollTracker`, sees that the `children` prop still holds the **exact same React Element object reference** created by `ScrollTracker`'s parent, and **skips re-rendering the entire `children` subtree automatically** — even without `React.memo`!
- **Lifting State Up (Single Source of Truth):**
  Whenever two sibling components need to reflect or coordinate the same changing data (for example, the step editor in `OnboardingStep.jsx` and the live draft preview in `PortfolioScreen.jsx`), **never keep two separate copies of state and try to sync them with `useEffect`**. Instead, lift the state up into their closest common ancestor (`WorkspaceProvider` in [WorkspaceContext.jsx](../../src/features/supplier-onboarding/model/WorkspaceContext.jsx)), pass the authoritative state down to both siblings, and pass dispatch/setter callbacks down for edits.

---

### 4.5 State Mechanics Deep Dive: Snapshots, Batching, Functional Updaters & Lazy Init
- **State Behaves Like a Camera Snapshot Per Render:**
  Calling `setCount(count + 1)` does **not** mutate the local `count` variable inside your currently executing event handler! During render `#1` (where `count` is `0`), JavaScript closes over `const count = 0`.
  ```jsx
  // BUG: Calling setCount(count + 1) three times in render #1 (count === 0):
  function handleTripleBad() {
    setCount(count + 1) // Queues: replace with 0 + 1 = 1
    setCount(count + 1) // Queues: replace with 0 + 1 = 1
    setCount(count + 1) // Queues: replace with 0 + 1 = 1 -> Next render is 1, NOT 3!
  }

  // FIX: Pass a Functional Updater (prev => next):
  function handleTripleGood() {
    setCount((prev) => prev + 1) // 0 -> 1
    setCount((prev) => prev + 1) // 1 -> 2
    setCount((prev) => prev + 1) // 2 -> 3 -> Next render is 3!
  }
  ```
  React places functional updaters `(prev) => ...` into an update queue on the Fiber node and pipes the output of each updater into the next during the next render pass. Always use functional updaters whenever new state depends on previous state (`setRetryCount((c) => c + 1)`, `setSelectedRole((cur) => ...)` in [App.jsx](../../src/app/App.jsx#L85)) or inside memoized callbacks/intervals to eliminate stale closures.

- **Automatic Batching in React 18 & 19:**
  In React 17, React only batched multiple `setState` calls inside React DOM click/input handlers; multiple `setState` calls after an `await fetch(...)` or inside `setTimeout` triggered 3–4 separate synchronous re-renders! **React 18+ (`createRoot`) enables Automatic Batching everywhere**: whether inside event handlers, `async/await` continuations, `Promise.then`, or `setTimeout`, updating `setSuppliers(items)`, `setTotal(total)`, `setError(null)`, and `setLoading(false)` in [SearchScreen.jsx](../../src/features/discovery/ui/SearchScreen.jsx) triggers **one single batched re-render**. *(In the rare case you must synchronously read updated DOM height immediately after setting state, `flushSync(() => setState(...))` from `react-dom` forces an immediate commit.)*

- **Lazy State Initialization:**
  Notice `useState(readStoredRole)` (passing the **function reference** without parentheses) in [UserRoleContext.jsx](../../src/entities/user/model/UserRoleContext.jsx#L39):
  - `useState(readFromLocalStorage())` **executes `localStorage.getItem` on every single render**, throwing away the result on renders `2..N`.
  - `useState(readFromLocalStorage)` or `useState(() => expensiveParse())` executes the initializer **only once on initial mount**.

- **Immutable Object & Array Update Recipes:**
  React checks `Object.is(prevState, nextState)` when you call `setState`. If you push into an existing array (`arr.push(x); setArr(arr)`), both references point to the exact same heap address (`Object.is(arr, arr) === true`), so **React bails out and refuses to re-render!** Always allocate a new top-level reference:
  - **Add item:** `setTasks((prev) => [...prev, newTask])`
  - **Delete item:** `setTasks((prev) => prev.filter((t) => t.id !== id))`
  - **Update 1 item:** `setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)))`
  - **Nested object field:** `setDraft((prev) => ({ ...prev, values: { ...prev.values, [name]: value } }))`

---

### 4.6 Deep Dive Into Every React Hook & How Hooks Actually Work in Memory

#### Why the Two Rules of Hooks Exist (Fiber Linked-List Internals)
1. **Only call Hooks at the top level** of your component or custom hook — never inside `if` conditions, `for` loops, nested functions, or after an early `if (loading) return <Spinner />`.
2. **Only call Hooks from React function components or `use*` Custom Hooks.**

*Why?* Hooks do not know their own variable names! Inside each component's Fiber node, `fiber.memoizedState` points to a **singly linked list of Hook cells** created in the exact call order of the very first render:
```text
Mount Render:   Slot 0: useState(query)  ──►  Slot 1: useState(page)  ──►  Slot 2: useEffect(fetch)
Broken Render:  Slot 0: useState(query)  ──►  [if (x) skipped Slot 1!] ──►  useEffect reads Slot 1's number! 💥
```
If a condition skips Slot 1 on render #2, the third hook call (`useEffect`) advances the pointer into **Slot 1** instead of Slot 2, tries to compare dependency arrays against a `page` integer, corrupts component memory, and throws React's `"Rendered fewer hooks than expected"` invariant error. Always place all hook calls unconditionally at the top of the component *before* any conditional `if (loading) return ...` JSX!

---

#### 1. `useReducer(reducer, initialArg, init?)` — Predictable State Machines
When a feature coordinates multiple interdependent sub-states that transition together under async race conditions — such as loading a draft, debounced autosaving, per-file upload progress/errors, and idempotent final submission — scattered `useState` calls invite impossible state combinations (e.g., `saving: true` and `error: 'Failed'` both stuck `true`).
- **Concept:** `useReducer` centralizes every state transition into a **pure standalone function `(state, action) => nextState`**. Components no longer mutate fields piecemeal; they `dispatch({ type: 'UPLOAD_FAILED', localId, error })`, declaring *what event occurred*, while the reducer deterministically computes the complete next state object.
- **Architectural Payoff in Supify ([workspaceReducer.js](../../src/features/supplier-onboarding/model/workspaceReducer.js)):**
  - Enforces revision counters so a slow older autosave response cannot overwrite newer keystrokes (`revision` coalescing).
  - Can be unit-tested directly in pure JavaScript (`expect(workspaceReducer(state, action)).toEqual(...)` in [workspace.test.js](../../src/features/supplier-onboarding/model/workspace.test.js)) in 2 ms without mounting any DOM!
  - `dispatch` is guaranteed by React to have a **permanently stable function identity** across every render (never changes in `useEffect` or `useCallback` dependencies).

---

#### 2. `useEffect(setup, dependencies?)` — Synchronizing With External Systems
- **True Mental Model (Synchronization, Not Lifecycle Events):**
  Beginners treat `useEffect(..., [])` as "`componentDidMount`". A much stronger mental model is: **`useEffect` synchronizes an external non-React system (network request, browser DOM listener, timer, WebSocket, `IntersectionObserver`, Supabase auth listener) with current React props and state.** Your `setup` function starts that synchronization, and your optional returned `cleanup` function stops/undoes that synchronization.

- **Exact Execution & Cleanup Timeline:**
  Suppose a user views `/suppliers/aravind-fasteners` and clicks to `/suppliers/kalyani-textiles`, changing `supplierId` in `useEffect(..., [supplierId])`:
  1. React renders `SupplierProfile` with `supplierId = 'kalyani-textiles'` and commits the new JSX (e.g., loading skeleton) to the DOM.
  2. The browser paints the updated screen so the user sees instant visual feedback.
  3. React runs the **previous render's cleanup function** (still closed over `supplierId = 'aravind-fasteners'`), aborting any in-flight request or unsubscribing old listeners.
  4. React runs the **new render's effect function** (closed over `supplierId = 'kalyani-textiles'`).
  5. When the user eventually navigates away and `SupplierProfile` unmounts, React runs the final cleanup function one last time.

- **Three Dependency Array Forms:**
  - `useEffect(fn)` *(omitted)* → Runs after **every single render** (rarely desired).
  - `useEffect(fn, [])` *(empty array)* → Runs once after initial mount; cleanup runs once on unmount (e.g., `supabase.auth.onAuthStateChange` subscription in [UserRoleContext.jsx](../../src/entities/user/model/UserRoleContext.jsx#L44)).
  - `useEffect(fn, [a, b])` → Runs after mount and after any render where `!Object.is(prevA, a)` or `!Object.is(prevB, b)`.

- **Preventing Async Race Conditions Inside `useEffect`:**
  If a user types `"fa"` (request A takes 600 ms) and then `"fast"` (request B takes 120 ms), request B resolves first, and 480 ms later stale request A resolves and overwrites the screen with wrong results! Always cancel or ignore stale responses in the cleanup function:
  ```jsx
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)

    supplierRepository
      .searchPage({ query: debouncedInput, page }, { signal: controller.signal })
      .then((res) => {
        setSuppliers(res.items)
        setLoading(false)
      })
      .catch((err) => {
        if (err.kind === 'aborted' || err.name === 'AbortError') return // Ignore cancelled request!
        setError(err.message)
        setLoading(false)
      })

    return () => controller.abort() // Cleanup cancels outdated fetch immediately!
  }, [debouncedInput, page])
  ```
  *(In [UserRoleContext.jsx](../../src/entities/user/model/UserRoleContext.jsx#L47), where Supabase promises don't take an `AbortSignal`, we use an incrementing `let syncId = 0; const currentId = ++syncId` guard so only the latest auth session transition commits state.)*

- **"You Might Not Need an Effect" (Two Classic Anti-Patterns):**
  1. **Never use `useEffect` + `useState` to derive data from existing props/state:** Writing `useEffect(() => setFiltered(items.filter(...)), [items, query])` forces React to render once with stale `filtered`, paint, run the effect, call `setFiltered`, and render a *second* time! Compute derived values inline during render (`const visible = ...`) or wrap expensive transforms in `useMemo`.
  2. **Never route user actions through `useEffect`:** If clicking "Approve" submits an API call and shows a toast, put that `await` logic directly inside `handleApprove` (`onClick` / `onSubmit`), not inside an effect watching `[isApprovedClicked]`.

---

#### 3. `useLayoutEffect(setup, dependencies?)` — Pre-Paint DOM Measurement
Runs at the exact same lifecycle point as `useEffect` *except* **synchronously right after React mutates the DOM and BEFORE the browser paints pixels to the monitor**. If a popover or tooltip must measure its own `getBoundingClientRect()` height and flip upward when near the bottom edge of the screen, `useEffect` would cause a 1-frame visual flash at the wrong coordinates before jumping; `useLayoutEffect` repositions it invisibly before paint. Because it blocks painting, use `useEffect` for 99% of logic and reserve `useLayoutEffect` strictly for synchronous layout measurements.

---

#### 4. `useRef(initialValue)` — Mutable Escape Hatch & Imperative DOM Access
`useRef(init)` returns a persistent plain object `{ current: init }` whose object identity remains identical for the entire lifetime of the component. Mutating `ref.current = next` is completely silent — **it never schedules a re-render**.
- **Two Essential Uses in Supify:**
  1. **Storing non-visual infrastructure state across renders:** Holding `toastTimer.current` (`setTimeout` ID in [App.jsx](../../src/app/App.jsx#L59)) so consecutive toasts cleanly `clearTimeout` the previous timer without re-rendering `App`, or holding a synchronous `submitLock.current = true` boolean lock so rapid double-clicks on "Submit" within the same frame cannot fire two network requests before React's next render disables the button!
  2. **Imperative access to Real DOM nodes:** Passing `ref={dialog}` to `<dialog ref={dialog}>` ([WorkspaceLayout.jsx](../../src/features/supplier-onboarding/ui/WorkspaceLayout.jsx#L34)) to call `dialog.current.showModal()`, passing `ref={sentinelRef}` to an empty bottom `<div>` for `IntersectionObserver` ([useInfiniteScroll.js](../../src/shared/hooks/useInfiniteScroll.js)), or calling `errorBannerRef.current?.focus()` on invalid form submission ([OnboardingStep.jsx](../../src/features/supplier-onboarding/ui/OnboardingStep.jsx)).
- **Purity Rule & React 19 Enhancement:** Never read or write `ref.current` during the component's main render body (only inside event handlers or `useEffect`). Also, in **React 19** (used by Supify), function components can accept `ref` directly as a standard prop (`function Input({ label, ref }) { return <input ref={ref} /> }`) without wrapping in legacy `React.forwardRef`!

---

#### 5. `createContext` & `useContext(Context)` — Dependency Injection Across Subtrees
- **How Context Works:** `createContext(defaultValue)` creates a broadcast channel. Wrapping a subtree in `<UserRoleContext.Provider value={contextValue}>` allows *any* descendant at any depth to call `useContext(UserRoleContext)` and subscribe directly to that value without intermediate components knowing it exists. *(Note: `defaultValue` inside `createContext(null)` is **only** used when a component calls `useContext` with NO matching `<Provider>` above it in the tree — useful in isolated unit tests!)*
- **The Context Re-Render Cascade & How to Solve It:**
  Whenever a `<Provider>` passes a new `value` reference (`!Object.is(oldVal, newVal)`), **every single component calling `useContext` on that Context re-renders**, bypassing `React.memo` on intermediate parents!
  - *Trap:* Writing `<UserRoleContext.Provider value={{ role, user, signIn }}>` inline creates a **brand-new `{}` object address every time the provider's parent re-renders**, forcing every consumer across the app to re-render unnecessarily.
  - *Fix (applied in [UserRoleContext.jsx](../../src/entities/user/model/UserRoleContext.jsx#L130) and [WorkspaceContext.jsx](../../src/features/supplier-onboarding/model/WorkspaceContext.jsx)):* Wrap methods in `useCallback` and wrap the provider's `value` object in `useMemo(() => ({ role, user, profile, authLoading, setRole, signIn, signUp, signOut }), [...])`. For high-frequency state vs static dispatchers, you can also split into two separate Contexts (`StateContext` and `DispatchContext`) or move granular selectors into Zustand.

---

#### 6. `useMemo` & `useCallback` — Referential Equality & Computation Caching
In JavaScript, primitives compare by value (`'buyer' === 'buyer'`), whereas objects, arrays, and functions compare by **heap memory reference** (`{} !== {}` and `(() => {}) !== (() => {})`). Every time a component function executes, every inline object, filtered array, and helper function declared inside it gets a **brand-new memory reference**.
- **`useMemo(() => computeValue(), [deps])`:** Calls your factory function during render and caches its **returned value**. On subsequent renders, if every item in `[deps]` passes `Object.is`, React skips running `computeValue()` and returns the cached reference. Use it for:
  1. Expensive CPU transformations (e.g., building multi-supplier comparison matrices in [ComparisonScreen.jsx](../../src/features/comparison/ui/ComparisonScreen.jsx)).
  2. Preserving referential identity for objects/arrays passed into Context `value` or `React.memo` children.
- **`useCallback(fn, [deps])`:** Caches the **function reference itself** across renders (`useCallback(fn, deps)` is equivalent to `useMemo(() => fn, deps)`). Without `useCallback`, passing `onOpenSupplier={(id) => navigate(...)}` to 12 `<SupplierCard />` items hands each card a fresh function address every render, silently breaking `React.memo(SupplierCard)`! Stabilizing `handleOpenSupplier`, `handlePrefetch`, and `showToast` with `useCallback` in [App.jsx](../../src/app/App.jsx#L64-L82) keeps child props referentially identical.
- **When NOT to Over-Memoize:** Every `useMemo`/`useCallback` allocates a closure and dependency array and runs `Object.is` checks every render. Wrapping a cheap `const fullName = first + ' ' + last` or a click handler on a plain HTML `<button onClick={...}>` adds code noise for zero gain.

---

#### 7. Custom Hooks & Modern React 18/19 Hooks (`useId`, `useTransition`, `useDeferredValue`, `useSyncExternalStore`)
- **Custom Hooks (`useDebounce`, `useInfiniteScroll`, `useDraftAutosave`, `useSupplierWorkspace`):**
  Any function starting with `use` that composes built-in hooks is a Custom Hook. Custom hooks let you extract complex browser plumbing out of UI components while hooking naturally into React's render and cleanup lifecycle.
  - *Crucial Concept:* **Custom hooks share stateful logic, NOT state itself!** If `SearchScreen` and `OnboardingStep` both call `useDebounce(...)`, each component owns completely independent `useState` and `useEffect` Fiber slots.
  - Look at how clean [useDebounce.js](../../src/shared/hooks/useDebounce.js) is in 10 lines — every keystroke changes `value`, triggering the previous effect's cleanup (`clearTimeout(timer)`) before the 250 ms timer can fire, until typing finally pauses for 250 ms:
    ```jsx
    export function useDebounce(value, delayMs = 250) {
      const [debounced, setDebounced] = useState(value)
      useEffect(() => {
        const timer = setTimeout(() => setDebounced(value), delayMs)
        return () => clearTimeout(timer) // Cancels pending update on next keystroke!
      }, [value, delayMs])
      return debounced
    }
    ```
- **Concurrent & Infrastructure Hooks in React 18/19:**
  - **`useId()`:** Generates a deterministic, unique ID string (`:r1:`) consistent across server and client hydration — ideal for pairing accessible `<label htmlFor={id}>` and `aria-describedby` attributes when multiple instances of a form field mount on one screen.
  - **`useTransition()` & `useDeferredValue(value)`:** Distinguish **urgent updates** (typing into a text input — must feel instant) from **non-urgent transitions** (re-rendering a heavy 2,000-row filtered chart). Wrapping `startTransition(() => setFilter(next))` lets React interrupt the background chart render whenever the user presses the next key, eliminating input lag without artificial time delays, while exposing an `isPending` boolean.
  - **`useSyncExternalStore(subscribe, getSnapshot)`:** The low-level React 18+ hook used under the hood by **Zustand** (`useTaskStore` in [taskStore.js](../../src/features/supplier-onboarding/model/taskStore.js)) to subscribe components to state stores living *outside* React's component tree without visual "tearing" during concurrent rendering.

---

### 4.7 SyntheticEvents, Error Boundaries, Portals & `<StrictMode>`
- **Event Delegation & `SyntheticEvent`:**
  Instead of attaching 500 separate native `addEventListener('click', ...)` callbacks to 500 buttons in a table, React attaches **one single delegated root listener per event type** on the `#root` container (`createRoot(document.getElementById('root'))`). When you click a button, the native browser event bubbles up to `#root`, React wraps it in a cross-browser normalized **`SyntheticEvent`** (`e.preventDefault()`, `e.stopPropagation()`, `e.target`, `e.currentTarget`), and walks the virtual Fiber tree simulating capture (`onClickCapture`) and bubble (`onClick`) handlers.
  - *Handler Invocation Trap:* Pass a function **reference** (`onClick={handleReset}` or `onClick={() => onSelect(id)}`), never a direct call (`onClick={onSelect(id)}`), which executes immediately *during rendering* and can cause an infinite render loop!

- **Error Boundaries ([ErrorBoundary.jsx](../../src/shared/ui/ErrorBoundary.jsx)):**
  In React 16+, an uncaught JavaScript exception thrown during rendering (`undefined.map(...)`) unmounts the entire React tree by default rather than leaving corrupted half-rendered UI on screen. You cannot wrap `<ChildScreen />` in a JavaScript `try { return <ChildScreen /> } catch {}` because `<ChildScreen />` only creates an Element descriptor — React calls `ChildScreen` *later* inside its own reconciler loop!
  - **How Error Boundaries Work:** An Error Boundary is a **Class Component** (the one pattern in React that still has no Hook equivalent) implementing:
    1. `static getDerivedStateFromError(error)` — called during the Render Phase when any descendant throws, returning `{ hasError: true, error }` to switch to a clean fallback UI ("Something went wrong" + "Return to Home").
    2. `componentDidCatch(error, errorInfo)` — called during the Commit Phase to log the error and `errorInfo.componentStack` for diagnostics.
  - **What Error Boundaries Do NOT Catch:** Errors inside **event handlers** (`onClick`/`onSubmit` — render hasn't broken, so wrap those in regular `try / catch` and show error state/Toast!), **asynchronous callbacks** (`fetch` rejections, `setTimeout`), server-side rendering, or errors thrown inside the Error Boundary itself.

- **Portals (`createPortal(children, domNode)` from `react-dom`):**
  If a deeply nested card has CSS `overflow: hidden` or `transform: translateY(0)`, even a modal with `position: fixed; z-index: 9999` inside it can get clipped or trapped in that parent's CSS stacking context. `createPortal(<ModalContent />, document.body)` physically mounts the DOM nodes directly under `<body>` while **keeping the component logically inside its React parent** — meaning `useContext` values and React `SyntheticEvent` bubbling still travel through the React component hierarchy!

- **`<StrictMode>` ([main.jsx](../../src/main.jsx)):**
  Wrapping `<App />` in `<React.StrictMode>` activates development-only correctness checks (stripped completely in `npm run build` with zero production overhead):
  1. **Double-invokes component bodies, `useState` initializers, `useMemo` callbacks, and `useReducer` reducers** to verify they are pure functions without hidden mutation bugs.
  2. **Runs `mount → cleanup → mount` once on every `useEffect` on initial mount** to immediately expose missing `clearTimeout`, `removeEventListener`, `observer.disconnect()`, or `controller.abort()` cleanups that would otherwise leak memory on route navigation.

---

### 4.8 Component Re-Render Mechanics, `React.memo`, Code Splitting (`React.lazy` + `<Suspense>`) & Prefetching
- **What Actually Triggers a React Re-Render?**
  There are **only three root triggers** for a component to re-render:
  1. **Its own state updates** (`useState` setter, `useReducer` `dispatch`, or external store `useSyncExternalStore` selector changing).
  2. **Its parent component re-renders** *(by default, when a parent re-renders, React recursively re-renders ALL of its direct children — even children whose props did not change at all!)*.
  3. **A Context it subscribes to via `useContext` emits a new `value`**.
  *(Notice a common misconception: "changing props triggers a re-render." Props can only change **because the parent re-rendered** — parent re-rendering is the real cause!)*

- **Controlling Unnecessary Re-Renders (Architecture First, `React.memo` Second):**
  1. **Push State Down (Colocation):** Don't store a modal input's per-keystroke state in the top-level layout if only the modal form needs it — keep rapidly changing state in the smallest leaf component possible so ancestors and siblings never re-render.
  2. **Wrap Pure Leaf/List Components in `React.memo`:** Wrapping `SupplierCard`, `ClaimRow`, `TrustBand`, `TrustScoreCard`, `VerificationStepper`, and `ExternalRegistryPanel` in `React.memo(...)` tells React: *"When my parent re-renders, shallowly compare each of my new props with `Object.is` against my previous props; if all props match, skip rendering me and my entire subtree."* Pair `React.memo` with `useCallback` / `useMemo` in the parent whenever passing callback or object props.

- **How `React.lazy`, `<Suspense>` & Hover Prefetching Work Under the Hood ([App.jsx](../../src/app/App.jsx#L13-L45)):**
  Bundling every screen (Landing, Search, Profile, Comparison, Verifier Console, 4-Step Onboarding, PDF Generator) into one monolithic JavaScript file delays initial First Contentful Paint on mobile networks.
  1. **Dynamic `import()` & Named-Export Adaptation:** `import('../features/discovery/ui/SearchScreen')` tells Vite to emit `SearchScreen` into its own separate hashed `.js` chunk (~5 kB gzip) and returns a Promise at runtime. Because `React.lazy` expects a module with a `default` export while Supify uses clean named exports, [App.jsx](../../src/app/App.jsx#L23) adapts them cleanly:
     ```jsx
     const loadSearch = () => import('../features/discovery/ui/SearchScreen')
     const SearchScreen = lazy(() => loadSearch().then((m) => ({ default: m.SearchScreen })))
     ```
  2. **How `<Suspense>` Catches Pending Chunks:** When a user first navigates to `/search`, React tries to render `<SearchScreen />`. Because the chunk hasn't finished downloading yet, `React.lazy` literally **throws the in-flight Promise** up the Fiber tree (just like an Error Boundary catches thrown Errors!). The nearest `<Suspense fallback={<PageSkeleton />}>` boundary catches that Promise, renders `<PageSkeleton />` immediately, attaches a `.then()` listener to the Promise, and automatically re-renders `<SearchScreen />` the instant the chunk resolves.
  3. **Intent-Based Hover/Focus Prefetching + Event-Level Splitting:** In [App.jsx](../../src/app/App.jsx#L39-L45) and `Header.jsx`, hovering (`onMouseEnter`) or focusing (`onFocus`) a navigation link calls `loadSearch()` *and* `supplierRepository.prefetch()` ~150–300 ms before the click lands, warming both the code chunk and data cache so route transitions feel instantaneous. Meanwhile, `downloadVerificationPDF.js` (~2.2 kB gzip) uses event-level `const { downloadVerificationPDF } = await import(...)` inside the button click handler so users who never export a PDF pay 0 bytes for it.

---

## 5. React Router 6 & Single-Page Application (SPA) Architecture Concepts

### 5.1 How Client-Side Routing Works & Why Static Hosts Need SPA Rewrites
- **HTML5 History API Mechanics:**
  In a traditional Multi-Page Application (MPA), clicking `<a href="/search">` makes the browser tear down the entire JavaScript runtime, fetch a fresh HTML document from the server, re-parse CSS/JS, and flash white. In a React SPA, React Router's `<Link>` and `<NavLink>` render real accessible `<a>` tags (so right-click *"Open in new tab"* still works!) but call `event.preventDefault()` on normal left-clicks. They then push the new URL onto the browser address bar via **`window.history.pushState({}, '', '/search')`** (or listen to `window.onpopstate` when the user clicks Browser Back/Forward), notify React Router's internal location store, and swap only the matched `<Route>` component inside `<main>` while keeping `Header`, Context providers, and memory caches alive.
- **Why Refreshing `/search` Needs [vercel.json](../../vercel.json):**
  When navigating inside the loaded app, `/search` never hits Vercel's CDN. However, if a user **presses F5 / Refresh** or pastes `https://supify-b2b.vercel.app/suppliers/kalyani-textiles` into a fresh tab, the browser sends a real `GET /suppliers/kalyani-textiles` HTTP request to the CDN. Because `dist/` only contains `index.html` and `assets/*`, a raw static host would return `404 Not Found`. Adding `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }` instructs Vercel to serve `index.html` (`200 OK`) for all app paths, letting React boot and React Router match `/suppliers/:supplierId` client-side.

### 5.2 Data Routers (`createBrowserRouter`), Nested Layouts (`<Outlet />`) & Navigation Guards (`useBlocker`)
- **Why Supify Uses `createBrowserRouter` + `<RouterProvider>` ([main.jsx](../../src/main.jsx)):**
  React Router 6.4+ introduced **Data Routers** (`createBrowserRouter` for production, `createMemoryRouter` for isolated Vitest integration tests). Unlike the older `<BrowserRouter>` wrapper, Data Routers lift routing history control above the component tree, unlocking advanced lifecycle capabilities — specifically **`useBlocker`** for unsaved-changes protection!
- **Nested Routes & `<Outlet />` Layout Composition:**
  Under `/supplier/*` ([App.jsx](../../src/app/App.jsx#L172)), parent route `<Route path="/supplier" element={<ProtectedRoute allowedRoles={['supplier']}><WorkspaceLayout /></ProtectedRoute>}>` wraps child routes (`index` dashboard, `onboarding/:step`, and nested `portfolio/*` sub-tabs). `WorkspaceLayout` mounts `<WorkspaceProvider>` and a persistent draft-status header once, and renders **`<Outlet />`** as the placeholder slot where matched child routes swap in and out without losing shared reducer state. Declarative `<Navigate to="/supplier/onboarding/organisation" replace />` handles clean alias redirects (`replace` avoids trapping the user's Back button in a redirect loop).
- **Blocking Accidental Data Loss With `useBlocker` ([WorkspaceLayout.jsx](../../src/features/supplier-onboarding/ui/WorkspaceLayout.jsx#L26)):**
  When a supplier has unsaved form edits (`isDirty`) or an in-flight submission (`submit.status === 'pending'`) and clicks an external nav link like `/search`, `useBlocker(({ nextLocation }) => ...)` intercepts the transition (`blocker.state === 'blocked'`) and opens a native modal `<dialog>`, offering **Stay here**, **Leave without saving** (`blocker.proceed()`), or **Save and leave** (`await saveDraft(); blocker.proceed()`).

### 5.3 URL as the Single Source of Truth & Role-Based Route Protection
- **URL State (`useSearchParams`, `useParams`, `useLocation`) vs `useState`:**
  A hallmark of production React engineering in Supify (`docs/AGENTS.md` invariant) is storing **every shareable view parameter in the URL**, not trapped inside ephemeral `useState`:
  - **`useParams()`** reads dynamic path segments (`/suppliers/:supplierId` → `{ supplierId: 'aravind-fasteners' }`, `/supplier/onboarding/:step` → `{ step: 'capabilities' }`).
  - **`useSearchParams()`** reads and updates query strings like React state (`/search?q=fasteners&band=verified&view=stream&page=2`, `/compare?ids=a,b`, `/suppliers/kalyani-textiles?claim=gst_registration`, `/verification?tab=queue`). Copying any URL into Slack or clicking Browser Back restores the exact filter, open claim drawer, tab, and page!
  - **`useLocation()`** provides `{ pathname, search, hash, state }`, used in `App.jsx` (`useEffect` on `location.pathname`) to restore scroll position to the top on page transitions.
- **Role-Based Access Control (`ProtectedRoute.jsx`) + Database Defense-in-Depth:**
  [ProtectedRoute.jsx](../../src/app/ProtectedRoute.jsx) reads `{ role, authLoading }` from `UserRoleContext`. While Supabase restores an asynchronous JWT session on page reload (`authLoading === true`), it renders `<PageSkeleton />` rather than prematurely rejecting a legitimate Supplier/Verifier; once resolved, if `!allowedRoles.includes(role)`, it renders an explicit Access Restricted notice with recovery actions. Critically, client-side route guards are **UX convenience, never real security** — real write authorization is enforced in Postgres via Supabase **Row-Level Security (RLS)** policies!

---

## 6. React State Architecture & Form Engineering Concepts

### 6.1 Choosing the Right State Home (The 5 Categories of React State)
Senior React architecture avoids dumping everything into one global store. Instead, every piece of data belongs in the category matching its **lifespan, sharing scope, and shareability**:
1. **Local Component State (`useState`):** Ephemeral UI state used by a single widget (whether a dropdown is open, current raw keystrokes `searchInput` before debouncing, modal open/close).
2. **Scoped Feature State (`Context` + `useReducer`):** Complex multi-step state shared across a bounded subtree (`WorkspaceContext` + `workspaceReducer.js` across `/supplier/*` routes), unmounted cleanly when leaving that console.
3. **App-Wide Session State (`Context` + `useMemo`):** Low-frequency identity/session state needed everywhere (`UserRoleContext` providing `{ role, user, profile, signIn, signOut }`).
4. **Cross-Page Persistent Client Store (Zustand + `persist`):** Granular client CRUD state that survives across routes and browser restarts (`useTaskStore` in [taskStore.js](../../src/features/supplier-onboarding/model/taskStore.js)).
   - *Why Zustand Excels Here:* Unlike Context (where any provider update re-renders *every* `useContext` consumer), Zustand holds state outside React and connects via `useSyncExternalStore` **selectors** (`const tasks = useTaskStore((s) => s.tasks)`). A component selecting `s.addTask` will **never** re-render when `s.tasks` changes! Adding `persist(..., { name: 'supify.supplier.checklist.v1' })` automatically hydrates and syncs `localStorage` in ~1.2 kB gzip with zero `<Provider>` boilerplate.
5. **URL State (`useSearchParams` / `useParams`) & Server Cache (`supplierRepository.js`):** Filters, tabs, pagination, deep-linked claims live in the URL; remote database entities live behind promise-deduplicated repository calls.

### 6.2 Form Engineering in React: Controlled Wizards, Validation UX, Accessibility & Autosave
- **Controlled Inputs vs Uncontrolled Inputs:**
  - **Controlled Input:** React state is the single source of truth. The `<input value={values.legalName} onChange={(e) => updateField('legalName', e.target.value)} />` always displays exactly what React state holds. This unlocks instant input formatting, live character counters, per-field error clearing on edit, cross-field validation, and debounced autosaving (used across all 10 fields of Supify's 4-step wizard in [OnboardingStep.jsx](../../src/features/supplier-onboarding/ui/OnboardingStep.jsx)).
  - **Uncontrolled Input:** The browser DOM node owns the value (seeded via `defaultValue` and read on submit via `inputRef.current.value` or `new FormData(e.currentTarget)`). Notably, **`<input type="file">` is always uncontrolled in React** because browser security forbids JavaScript from programmatically setting a file path string on an input — instead, you read `event.target.files` inside `onChange` (as in Supify's evidence uploader).

- **Production Multi-Step Form Engineering Patterns in Supify:**
  1. **Reward Early, Punish Late Validation Timing (`validation.js`):** Validating empty required fields on the very first keystroke yells at the user before they finish typing. Instead, validate fields on **`onBlur`** or **step/form `onSubmit`**, and once a field is marked invalid, re-validate on **`onChange`** so the red error message disappears the instant the user fixes it!
  2. **Accessible Error Summary & Keyboard Focus Management:** When a user submits a step with errors, screen-reader and keyboard users may not see offscreen red borders. [OnboardingStep.jsx](../../src/features/supplier-onboarding/ui/OnboardingStep.jsx) renders a `role="alert"` error summary list with `tabIndex={-1}` and calls `errorSummaryRef.current?.focus()` so assistive tech announces all issues immediately, while each field binds `aria-invalid="true"` and `aria-describedby`.
  3. **Debounced Background Autosave (`useDraftAutosave.js`):** Watching dirty form values through a 500 ms debounce timer persists drafts quietly to `workspaceRepository` without hammering `localStorage`/network on every single character typed.
  4. **Double-Submit & Retry Idempotency:** Combining a disabled submit state (`submit.status === 'pending'`), a synchronous `useRef` lock, and a deterministic `idempotencyKey` passed to `supplierRepository.submitWorkspace(payload, { idempotencyKey })` guarantees that double-clicking or retrying a timed-out request never inserts duplicate supplier rows in Supabase!

---

## 7. Interactive React UI Patterns: Debounce, Pagination & Infinite Scroll

- **Debouncing (`useDebounce.js`) vs Throttling:**
  - **Debouncing** waits until a burst of rapid events **stops for `N` ms** before emitting the final value once (`SearchScreen.jsx` waits 250 ms after typing pauses before syncing `?q=` and querying `supplierRepository`; `useDraftAutosave.js` waits 500 ms before saving drafts).
  - **Throttling** enforces a maximum execution rate — firing **at most once every `N` ms** continuously throughout an ongoing stream (best for scroll progress indicators or window drag/resize handlers).
- **Pagination (`Pagination.jsx`) vs Infinite Scroll (`useInfiniteScroll.js`) vs Virtualization:**
  - **Page Pagination (`?view=pages&page=2`):** Keeps DOM node count bounded (`PAGE_SIZE = 6`), preserves shareable page URLs so users can bookmark page 2, and keeps page footers reachable.
  - **Infinite Scroll (`?view=stream`):** Appends items seamlessly (`streamLimit` grows `6 → 12 → 18`) using the browser's asynchronous **`IntersectionObserver` API** inside [useInfiniteScroll.js](../../src/shared/hooks/useInfiniteScroll.js). Unlike legacy `window.addEventListener('scroll', ...)` handlers that fire dozens of times per second on the main thread and trigger layout thrashing via `getBoundingClientRect()`, `IntersectionObserver` runs off the main thread and fires only when the bottom sentinel `<div ref={sentinelRef} />` enters `rootMargin: '120px'` — disconnecting cleanly in `useEffect`'s return callback!
  - **Virtualization (Windowing):** Libraries like `@tanstack/react-virtual` mount only the ~12 rows currently inside the viewport out of 50,000 items. For moderate lists, CSS `.cv-auto` (`content-visibility: auto`) achieves most of the paint/layout savings with zero JS bundle cost.

---

## 8. Async Data Fetching in React, REST `fetch` Architecture & Supabase BaaS

### 8.1 Explicit Async UI State Modelling & Our Native `httpClient.js`
- **Every Async Screen Must Model 4 States Explicitly:**
  Never assume the happy path (`suppliers.map(...)`). Every data-driven React view in Supify models:
  1. **Loading:** Layout-matched skeleton placeholders (`CardGridSkeleton`, `ProfileSkeleton`, `PageSkeleton` in [Skeleton.jsx](../../src/shared/ui/Skeleton.jsx)) that prevent Cumulative Layout Shift (CLS).
  2. **Error + Actionable Recovery:** Clear message + **Retry** button (incrementing `retryCount` in `useEffect` dependencies to re-trigger the fetch cleanly).
  3. **Empty / Zero-Match:** Helpful state ("No suppliers match these filters" + **Clear filters** CTA) rather than an ambiguous blank white box.
  4. **Populated Data (plus Not-Found):** Domain-mapped objects rendered through canonical entity components.
- **Why Native `fetch()` + [httpClient.js](../../src/shared/api/httpClient.js) Over `axios` (0 kB Overhead):**
  Remember the #1 `fetch()` gotcha: **`fetch()` only rejects its Promise on network failure or `AbortController` cancellation — HTTP `404` and `500` resolve normally with `response.ok === false`!** Our 80-line `fetchJson()` wrapper adds:
  - Explicit `if (!response.ok) throw new HttpError(..., { status, kind: 'http' })`.
  - Per-attempt `AbortController` combining caller unmount `signal` with an `8000 ms` timeout timer.
  - Exponential backoff retry (`300ms * 2^(attempt - 1)`) strictly on transient `5xx`, timeout, or network failures — **never** retrying deterministic `4xx` client errors (`400`, `401`, `403`, `404`).
- **Wire-to-Domain Adapter Boundary ([adapter.js](../../src/entities/supplier/model/adapter.js)):**
  React UI components never read raw snake_case wire JSON (`legal_name`, `verified_at`, `valid_until`). `toSupplier()` and `toVerificationTask()` normalize wire payloads once at the repository boundary into stable camelCase domain shapes, isolating all React components from backend schema shifts.

### 8.2 Optimistic vs Non-Optimistic Updates & Live Cloud Services
- **Optimistic vs Non-Optimistic UI:** Optimistic UI updates React state immediately before server confirmation for low-risk reversible actions (shortlist toggles), rolling back on error. **Non-Optimistic UI** waits strictly for database confirmation on high-trust compliance actions — in Supify, a verifier approving an attestation waits for confirmation and never paints an unconfirmed green "Verified" badge early.
- **Three Live External Systems Connected to Supify:**
  1. **Supabase Cloud Postgres + Auth + Row-Level Security ([supabaseClient.js](../../src/shared/api/supabaseClient.js)):** Queries and mutates `suppliers`, `verification_tasks`, `verification_decisions`, and `profiles`. Public `signUp` restricts selectable roles to `['buyer', 'supplier']`, while Postgres **RLS policies** validate the user's JWT role on every SQL `INSERT`/`UPDATE` (returning SQLSTATE `42501` if unauthorized) — making `VITE_SUPABASE_PUBLISHABLE_KEY` safe in browser bundles. Falls back seamlessly to `/data/*.json` fixtures when unconfigured or under Vitest.
  2. **GLEIF Global LEI Registry API (`api.gleif.org`):** Live corporate entity verification in `ExternalRegistryPanel.jsx` modeling `pending_external`, `matched` / `no_match`, and `provider_unavailable` + Retry.
  3. **REST Countries API (`restcountries.com`):** Live jurisdiction, currency, and timezone enrichment in `SupplierProfile.jsx` backed by an in-memory `Map` cache.

---

## 9. Testing React Applications: Vitest & React Testing Library (RTL)

### 9.1 React Testing Philosophy & Our 10-Suite (52-Test) Pyramid
React Testing Library is built around one guiding principle: **"The more your tests resemble the way your software is used, the more confidence they can give you."** Instead of testing fragile internal implementation details (like inspecting internal `useState` hook names or class state), RTL renders real React trees into `jsdom`, finds elements the way a sighted or screen-reader user finds them (by accessible ARIA role and label), interacts via real browser event sequences, and asserts visible DOM outcomes.
- **Unit Tests (fast pure logic):** `httpClient.test.js` (retry/timeout/404, `useDebounce`), `workspace.test.js` (`validation.js`, pure `workspaceReducer`, Zustand `taskStore` CRUD), `downloadVerificationPDF.test.js` (PDF stream structure & string-injection escaping).
- **Component & Accessibility UI Tests:** `primitives.test.jsx` (`Modal` Escape/backdrop/ARIA, `Tabs` ArrowRight/ArrowLeft roving focus, `Dropdown`, `Pagination`, `Toast`), `adapter.test.jsx` (`TrustBand` & `ClaimRow` invariants).
- **Full Routed Integration Tests:** `SearchScreen.test.jsx`, `ComparisonScreen.test.jsx`, `VerificationDashboard.test.jsx`, `workspace.test.jsx`, and `supplierRepository.supabase.test.jsx` — mounting full routed trees inside `MemoryRouter` / `createMemoryRouter` and Context providers with mocked `fetch`/Supabase layers.

### 9.2 Mastering RTL Queries (`getBy` vs `queryBy` vs `findBy`) & `userEvent`
- **Choosing the Right Query Prefix:**
  - **`screen.getByRole(...)`** *(synchronous, throws if missing)* — Default choice to assert an element is currently rendered in the DOM.
  - **`screen.queryByRole(...)`** *(synchronous, returns `null` if missing)* — Use **only** to assert an element is **absent** (`expect(screen.queryByRole('dialog')).not.toBeInTheDocument()`).
  - **`await screen.findByRole(...)`** *(asynchronous Promise, retries with `waitFor` up to 1000 ms)* — Essential whenever waiting for UI that appears after an **async `useEffect` fetch, `React.lazy` chunk load, or Promise state update** (automatically wraps state updates in React's `act()` boundary so tests never flake!).
- **Query Priority (Accessibility First):** `getByRole('button', { name: /approve/i })` → `getByLabelText` (form inputs) → `getByPlaceholderText` → `getByText` → `getByTestId` (escape hatch only).
- **`userEvent.setup()` Over `fireEvent`:** `fireEvent.click(btn)` dispatches a single synthetic click event even on an unfocusable element; `const user = userEvent.setup(); await user.click(btn); await user.type(input, 'ISO')` simulates the full browser interaction sequence (`pointerover → pointerdown → focus → keydown → beforeinput → input → keyup`), catching real accessibility and focus bugs.

---

## 10. Vite Build Pipeline, Environment Security, Vercel Deployment & Ownership

### 10.1 How Vite Serves Dev Modules vs Optimizes Production Bundles
- **`npm run dev` (Instant Native ESM + HMR):** Instead of bundling the entire project before starting, Vite serves source files natively as browser ES Modules on demand and uses **Hot Module Replacement (HMR)** (`@vitejs/plugin-react` Fast Refresh) to swap edited React components in <50 ms **while preserving live `useState`/`useReducer` values on screen**!
- **`npm run build` (Production Rollup/Rolldown Bundle in `dist/`):** Performs static tree-shaking, minification, Tailwind CSS purging (~7.5 kB gzip CSS), content-hashed immutable asset naming (`SearchScreen-CUEAu558.js`), route chunking via `React.lazy`, and long-term cached vendor chunk splitting (`react-vendor`, `supabase-vendor`, `state` in [vite.config.js](../../vite.config.js)).
- **Static `import.meta.env.VITE_*` AST Replacement Rule ([env.js](../../src/shared/config/env.js)):**
  Vite exposes **only** variables prefixed with `VITE_*` to client code (protecting server secrets from leaking into public JS bundles) and replaces exact `import.meta.env.VITE_SUPABASE_URL` tokens via **static AST text replacement** at build time. Aliasing `const raw = import.meta.env; raw.VITE_SUPABASE_URL` breaks static replacement and evaluates to `undefined` in production — always access `import.meta.env.VITE_*` directly!

### 10.2 Quick Supify Project & Team Ownership Card
- **Live Production URL:** `https://supify-b2b.vercel.app` (SPA routing via [vercel.json](../../vercel.json))
- **Tested 5-Component Verifier Dashboard (`src/features/verification-dashboard/ui/`):** `VerificationDashboard` + `TrustScoreCard` + `VerificationStepper` + `ExternalRegistryPanel` (GLEIF LEI) + `ReviewQueueTable` (Modal + Infinite Scroll).
- **4-Member Ownership:**
  - **Tanish Singla:** `App.jsx` (`React.lazy`, Suspense, hover prefetch, Toast), `SearchScreen` (debounce, pagination, infinite scroll, URL state), `SupplierProfile` + REST Countries API, `httpClient`, `externalRegistryClient`, `env.js`, `shared/ui/*`, `shared/hooks/*`, `vite.config.js`, Vercel deployment, 5 test suites.
  - **Vishal:** `supplier-onboarding/*` (`WorkspaceLayout`, `WorkspaceDashboard`, `OnboardingStep`, `PortfolioScreen`), `WorkspaceContext` (`useReducer`), `useDraftAutosave`, `taskStore` (Zustand `persist` CRUD), Supabase Postgres/Auth/RLS integration & React audit hardening (PR #18 & PR #19), workspace & Supabase tests.
  - **Archit Sublok:** `VerificationDashboard` 5-component set, `downloadVerificationPDF.js` client-side `%PDF-1.4` generator + PDF unit tests.
  - **Parth Dhingra:** `ComparisonScreen` side-by-side matrix (`?ids=`, `Set`, `useMemo`, Copy Link clipboard + `ComparisonScreen.test.jsx`), `SupplierCard` (`React.memo`, `<TrustBand />`), responsive `Header` & mobile drawer.
- **Key Configuration Spots:** Debounce `250` ms → [SearchScreen.jsx#L35](../../src/features/discovery/ui/SearchScreen.jsx#L35) · Page size `6` → [SearchScreen.jsx#L10](../../src/features/discovery/ui/SearchScreen.jsx#L10) · HTTP timeout `8000` ms & retries → [httpClient.js#L21](../../src/shared/api/httpClient.js#L21).
