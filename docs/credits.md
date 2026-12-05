# Original assets and credits

Mini Market Manager's map, 3D character and produce models, interface, procedural label textures, favicon, and audio are original work created for this repository. The game takes inspiration from the broad farm-and-market management genre; it does not use assets from another game.

The world artwork combines original Blender-authored props with procedural Three.js meshes. The player model and its four skeletal animation clips are authored in Blender by `scripts/author-player.py`; the editable source is `assets/blender/player.blend` and the runtime asset is `public/models/player.glb`. No Mixamo or third-party character assets are used. Project-authored SVGs provide interface icons, and canvas textures provide world labels. Sound feedback is generated procedurally in the browser. No external model download, paid art pack, or third-party sound recording is required to play.

The interface bundles **DM Sans**, by the DM Sans Project Authors, and **Outfit**, by the Outfit Project Authors, from [Google Fonts](https://github.com/google/fonts), with the upstream SIL Open Font License 1.1 texts in [public/fonts](../public/fonts). The interface also bundles Noto Sans Arabic under its accompanying SIL Open Font License.

The production bundle includes **Three.js** by the three.js authors under the MIT License. The minified Three.js chunk keeps its `@license` header (`esbuild.legalComments: 'inline'` in `vite.config.ts`), and the full license text ships as [public/licenses/three.js.txt](../public/licenses/three.js.txt), served at `licenses/three.js.txt` in every build. Update that file together with the Three.js dependency.

Project-authored code and assets are distributed under the repository's MIT license. Dependencies such as Three.js, Vite, TypeScript, Vitest, ESLint, and Prettier are separate projects with their own licenses and copyright notices. Their inclusion does not transfer ownership of those projects to this repository.

When adding an external asset in the future, record its author, source URL, license, and any required attribution here. When replacing procedural artwork, preserve the model factory contracts and product identifiers so gameplay systems remain independent of the art files.
