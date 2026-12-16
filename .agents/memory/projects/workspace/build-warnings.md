# Build warning investigations

[observed] (2026-12-16) The VPS root build reported Next.js selecting a lockfile in the parent home directory instead of the monorepo. Explicit monorepo roots removed root inference from production config loading in all three Next.js apps.

[observed] (2026-12-16) Tailwind node loader 4.2.1 calls deprecated `module.register()`; 4.3.5 prefers `registerHooks()`. All three Next.js apps passed production-config loading and actual stylesheet compilation with `module.register()` blocked after updating their Tailwind/PostCSS pair.

[observed] (2026-12-16) Related context: [shared environment](shared-environment.md) and [Astro build resolution](../so-hub-site-v2/astro-site.md). These checks did not run a full monorepo production build.

[observed] (2026-12-16) A later VPS build rejected the viewer calendar's `style jsx global` attributes. After adding an app-local React style-attribute augmentation and registering `dist/**` as a Turbo build output, a complete root `pnpm build` passed all five build tasks without the reported missing-output warnings.
