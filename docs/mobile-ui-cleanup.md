# Mobile UI cleanup

Goal: more of the market visible on phones, without removing features or touching saves. Desktop and tablets keep their layout. Phones are touch screens up to 700 px wide in portrait or up to 600 px tall in landscape (`PHONE_QUERY` in `src/game/ui/phone.ts`; the CSS block at the end of `styles/main.css` uses the same query).

## Main view on phones

Kept: money, level and XP, **Manage**, basket with capacity, the goal card and its pointer, joystick, **Sprint**, and the ••• menu with Help, Sound, Pause and Settings.

Changed:

- **Player account** (cloud sign-in and cloud backups) moved from the ••• menu to Settings → Player account. The account dialog opens after Settings has closed, so the pause state stays correct. The ••• menu now fits in one row.
- **Basket:** while it is empty, only the heading with `0 / 8` shows. Carried items bring the product row back; the full list stays one tap away.
- **Status:** “Saved on this device” no longer stays on screen; saving is automatic. A failed save (`Saving unavailable…`) still shows. “Ready for offline play” shows for four seconds after start, then fades. “Preparing” and “unavailable” stay visible.
- **Desktop hints:** the WASD hint was already hidden on touch screens, and Sprint already says “Hold”. Settings now also hides the keyboard bindings on touch screens. Walking speed, sprint upgrades and “Reset movement settings” remain.

## Settings on phones

Settings starts with camera zoom, the account row and sound. Language moves to the end, after backups. Every option and backup action is still there.

## Language

New text is English only (`Player account`, `Sign in for cloud backups`, `Open account`). Arabic and Sorani fall back to English; existing translations are unchanged.

## Shared entry points

- `src/main.ts`: the Settings dialog adds the phone-only account row and moves the language section on phones.
- `src/game/ui/Hud.ts`: marks an empty basket (`basket-empty`).
- `src/game/ui/MovementSettings.ts`: wraps the key bindings in `.keyboard-controls`.

## Tests

`e2e/mobile-ui.spec.ts` runs only in phone projects (`playwright.mobile.config.ts`: iPhone Pro 402 × 874 and Pro Max 440 × 956). It checks the kept controls, the empty-basket row, hidden status and account button, the visible save error, the ••• menu, and the Settings route to the account. `e2e/purchase-pads.spec.ts` and `e2e/mobile-gestures.spec.ts` pass on both phones.

`e2e/sorani.spec.ts` (390 × 844) opens the account from the ••• menu. On the desktop configuration that viewport has a fine pointer and keeps the button. In a phone project it would need the Settings route.
