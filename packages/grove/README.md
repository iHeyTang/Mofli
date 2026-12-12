# @mofli/grove

[GitHub](https://github.com/iHeyTang/Mofli) · [Issues](https://github.com/iHeyTang/Mofli/issues)

A little grove of Mofli companions: the Bloub 2D rig with generic overlay motion channels (`lift`, `sway`, `tilt`, `squash`), an optional 3D-projected paws mount and declarative contour synthesis (`BloubContourSpec`), four skins, fifty-three data-driven 2D accessories (including stackable coat patterns), eleven reactive interactive stage props (`@mofli/grove/desk`), six pure-JSON declarative attachments (`star-halo`, `prop-boba`, `prop-magic-wand`, `kitsune-tail`, `flowing-ribbon`, `signal-antenna`), six declarative custom eye packs, and twenty-four curated color-and-material presets (including six declarative silhouette presets), built on `@mofli/core`.

## Use the collection

Install in your own application or resource project:

```sh
npm install @mofli/core @mofli/grove
```

Import `grovePack` (also the default export) to register the entire collection. Use `@mofli/grove/rigs/bloub`, `@mofli/grove/skins/mofli-dough`, `@mofli/grove/accessories`, or `@mofli/grove/desk` to build on individual resources. All resource labels and descriptions are in English.

Mallow, Pip and Pebble use IDs mofli-dough, mofli-bean and mofli-stone.

Grove depends only on core. Developers can extend its rigs and skin factories, or use core alone to author an independent resource pack.

Bloub-derived code retains its MIT attribution. See THIRD_PARTY_NOTICES.md.

## Contribute to Grove

To change the built-in collection itself, clone Mofli and follow the [source development guide](https://github.com/iHeyTang/Mofli/blob/main/CONTRIBUTING.md). Its implementation lives in packages/grove/src; accessory definitions are JSON under accessories.

From the Grove source directory, run:

```sh
npm run dev
```

Studio reads `mofli.project.ts` in this directory and loads `src/index.ts` directly. Edit the rigs, skins or accessory JSON under `src/` to preview changes. Save the composition to this project, then run `npm run check` and `npm run export:pet`.

Studio is a development dependency only. The published resource package contains its runtime exports; it does not require the project configuration to be consumed.

## License

Mofli v0.1 is a prototype. Mofli code is licensed under [MIT](LICENSE). Third-party code retains its original attribution; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
