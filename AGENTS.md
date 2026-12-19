# Project Architecture & Design Constitution: Frutiger Metro DE

## 1. Core Stack (Strict Adherence)
- **Compositor:** Wayfire (C++ / wlroots, `wlr-layer-shell` enabled). Do NOT generate Hyprland or Sway configs.
- **Shell UI Framework:** AGS v2 (Astal libraries, TypeScript + SCSS, GTK4).
- **Native Backend / Plugins:** C++17/20 (Meson + Ninja build system) for Wayfire custom plugins and lightweight DBus system daemons.
- **Typography:** Primary: `Fira Sans` (`Light` 300 / `ExtraLight` 200 for headers, `Regular` 400 for body). Fallback: `Selawik`, `sans-serif`.

## 2. Visual Language: Windows 8 Frutiger Metro
- **Zero Blur / Zero Glass:** Strictly NO `backdrop-filter`, Gaussian blur, drop shadows, or rounded corners (`border-radius: 0px` everywhere).
- **Color Palette:** High-contrast solid color blocks (`#00ABA9` Teal, `#2D89EF` Blue, `#DA532C` Orange, `#603CBA` Purple, `#1D1D1D` Metro Dark Base, `#111111` Charms Bar Black).
- **Backgrounds:** Crisp SVG vector silhouettes and diagonal Frutiger Metro geometric wave patterns rendered via SCSS background layers.
- **Motion & Physics:** Fast, sharp deceleration curves (`cubic-bezier(0.1, 0.9, 0.2, 1.0)`). Horizontal panning only for the Start Screen; vertical scrolling is forbidden on the tile grid.

## 3. Window & App Behavior
- **Metro System Apps** (e.g., `metro-settings`, Start Screen, Lockscreen): Launch borderless, fullscreen (`0,0` to `100%`), mimicking Windows 8 Modern UI.
- **Standard Desktop Apps:** Launch as regular floating/managed windows on the Wayfire desktop, supporting Metro Snap (25% / 75% split).

## 4. Monorepo Conventions
- Keep UI logic strictly inside `shell/` and native C++ code inside `compositor/` and `daemon/`.
- Never leave placeholder `TODO` stubs in core layout or IPC bindings; write complete, compilable TypeScript, SCSS, and C++ code.
