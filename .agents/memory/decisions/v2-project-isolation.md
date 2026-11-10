# V2 project isolation

[stated] (2026-11-10) Keep the existing scheduling system operational while V2 is developed in separate projects named `so-api-v2`, `so-hub-app-v2`, and `so-hub-site-v2`; complete and validate V2 before later migration.

[observed] (2026-11-10) Current V2 work is separated into those project directories; verify live repository state before assuming deployment or cutover status. See [API foundation](../projects/so-api-v2/api-foundation.md), [native app](../projects/so-hub-app-v2/native-app.md), and [Astro site](../projects/so-hub-site-v2/astro-site.md).
