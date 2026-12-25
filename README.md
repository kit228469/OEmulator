# OEmulator — Android UI prototype

This is a UI-only prototype. It does not launch virtual machines yet.

## Original Liquid Glass integration

The project is configured for the original `bilalgursen/liquid-glass` React components:
- React 19
- Tailwind CSS v4
- Vite alias `@` -> `src`
- WebGL2 glass renderer with CSS fallback where WebGL2 is unavailable or reduced motion is enabled

Install the upstream component files verbatim:

```bash
npm install
npm run setup:glass
npm run dev
```

The setup command uses the official upstream shadcn registry:
`https://liquidglass.onemorethink.dev/r/liquid-glass.json`

The app imports upstream `GlassCard` from `@/components/liquid-glass`. These are original library components, not CSS recreations. Some other controls in the upstream set require the UI SDK packages; their beta versions are pinned in `package.json`.

## Android
For Android packaging, add Capacitor in a later stage. The current build is a responsive web UI suitable for an Android WebView shell.

## QEMU status
QEMU is not integrated in this UI-only stage. All listed systems are sample UI entries; no virtual machines are started.
