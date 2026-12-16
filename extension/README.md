# Antigravity Focus Queue (Chrome Extension — MV3)

A lightweight, zero-build Chrome Extension for **Antigravity Web UI** (`http://localhost:4400`, custom `--hub-port`, `127.0.0.1`, and `https://*.antigravity.google/*`) that eliminates attention fragmentation when running 5+ concurrent AI coding agents.

## Key Capabilities

- **3-Stage Responsive Hybrid Rail (Zero Top-Jump)**:
  - **Wide (`availableRightPx >= 188px`)**: Borderless `156px` margin strip that blends seamlessly into the right margin and softly reveals a card border on hover.
  - **Medium (`64px <= availableRightPx < 188px` or `Micro` mode)**: Slim `38px` Micro Icon-Dot rail that smoothly expands in-place leftward on hover into the full titled list (`168px`, `180ms` grace leave delay).
  - **Narrow / Aux Open / Collapsed (`availableRightPx < 64px`)**: Shrinks in-place horizontally at the exact same vertical anchor into a `26px` right-edge vertical ear (`●2` / `✓2`) — never jumping to the top-right toolbar.
- **Consistent Visual-Center Anchor**: Default `Middle (38vh)` anchor mirrors Antigravity's native left turn dots while growing strictly downward-only with append-only row ordering to prevent misclicks. Configurable to `Top (12vh)`, `Middle (38vh)`, or `Lower (52vh)` in the popup.
- **Zero-Reload SPA Navigation**: Click any pending Request or Completed item to switch instantly via TanStack Router (`window.history.pushState` in the `MAIN` world), even if the conversation's project folder is collapsed in the sidebar.
- **Cross-Platform Smart Notifications**:
  - Notifies when background agents finish (`RUNNING -> IDLE`), filling the native notification gap.
  - Smart anti-duplicate mode notifies for background approval requests when the tab is focused on a *different* chat or when browser web notification permission isn't granted.
  - Persists click targets in `chrome.storage.session` so MV3 Service Worker sleep never breaks click-to-jump.
- **Tab Title Badge**: Safely prefixes `document.title` with `[!N]` or `[✓N]` without colliding with React title updates.
- **Strict Page Fingerprinting**: Remains 100% silent on unrelated `localhost` apps unless verified Antigravity Web UI DOM markers are present.

## Load Unpacked (Zero Build Step)

1. Open Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `extension/` folder.
4. Open your Antigravity Web UI (`agy --hub`, default `http://localhost:4400`).

## Verification Checklist

1. **Instant Demo Test (No Live Approvals Needed)**:
   - Open an Antigravity Web UI tab and click the extension icon in Chrome's toolbar.
   - Toggle **Mock Demo mode** ON to preview Requests, Completed items, hover popovers, and tab title badges.
   - Switch **Rail mode** (`Auto` / `Micro` / `Expanded`) and **Vertical anchor** (`Top` / `Middle` / `Lower`).
2. **3-Stage Right-Space Avoidance**:
   - Resize the browser window or open a right Auxiliary pane (Diff / Artifact / Terminal).
   - Confirm smooth in-place horizontal transitions: `156px` borderless strip → `38px` micro dot rail (hover expands leftward) → `26px` edge-docked vertical ear (hover/click expands leftward), all locked to the exact same vertical anchor.
3. **Zero Side-Effects on Other Localhost Apps**:
   - Visit another local dev server (e.g. `http://localhost:3000` or `http://localhost:5173`).
   - Confirm no Shadow DOM widget is injected, no API requests are made, and `document.title` is untouched.
