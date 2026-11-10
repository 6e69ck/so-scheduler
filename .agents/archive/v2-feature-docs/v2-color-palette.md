# Color Palette (Catppuccin Mocha)

Status: active specification for Soaring Eagles V2 applications (`so-hub-app-v2`, `so-hub-site-v2`, and shared design tokens).

Dependencies: [Native app design rules](v2-native-design.md), [React Native app](v2-native-app.md).

## Theme Base: Catppuccin Mocha

The Soaring Eagles V2 applications are built strictly on the **Catppuccin Mocha** dark palette, emphasizing low eye-strain, high contrast readability, and a distinctive **Mauve (Purple) accent**.

### Core Palette Tokens

| Token Name | Catppuccin Mocha Role | Hex Code | App & System Usage |
| :--- | :--- | :--- | :--- |
| `background` / `base` | Base | `#1e1e2e` | Primary screen background |
| `panel` / `mantle` | Mantle | `#181825` | Card backgrounds, top bar background, modal sheets |
| `accentInk` / `crust` | Crust | `#11111b` | Contrast ink for active elements, deep inputs |
| `panelAlt` / `surface0` | Surface 0 | `#313244` | Secondary button backgrounds, inactive states |
| `line` / `surface1` | Surface 1 | `#313244` / `#45475a` | Borders, subtle dividers, hair-line rules |
| `text` / `foreground` | Text | `#cdd6f4` | Primary high-contrast typography |
| `muted` / `subtext0` | Subtext 0 | `#a6adc8` | Secondary labels, dates, meta information |
| **`accent`** | **Mauve (Purple)** | **`#cba6f7`** | **Primary brand accent**: active buttons, active tabs, event indicators, event notification badges |
| `danger` / `red` | Red | `#f38ba8` | Error messages, destructive actions, high-priority notification accents |
| `green` | Green | `#a6e3a1` | Success states, fully-staffed indicators |
| `yellow` | Yellow | `#f9e2af` | Warning states, partial staffing |

---

## Accent Semantics in UI Components

1. **Purple Accent (`#cba6f7` - Mauve)**:
   - Primary interactive buttons ("Going" RSVP, Submit, Active Tab).
   - Calendar highlights and current day indicator.
   - **Event Notifications**: Event-type notification items carry the purple accent bar and label to distinguish upcoming show and event alerts.

2. **Red Accent (`#f38ba8` - Red)**:
   - **High-Priority Notifications**: Urgent announcements, mentions, and `@everyone` alerts display a bold red accent bar and red priority label.
   - Error feedback and cancellation states.

3. **Neutral / Normal Notifications**:
   - Informational and standard notifications use neutral panel styling (`#181825`) with standard dividers (`#313244`) and muted metadata text (`#a6adc8`), intentionally omitting decorative color accents to maintain visual hierarchy.
