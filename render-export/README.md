# Cabinet Cycles Export

## Workflow
1. Open the live cabinet and allow every selected model to load.
2. Open **Фотореалистичный рендер**, choose a view, resolution and lighting mode.
3. **Экспортировать сцену в Blender** saves a local ZIP. On browsers supporting the File System Access API the archive is streamed directly to disk. Otherwise the download is assembled from ZIP chunks.
4. Extract the archive and run the enclosed `import_render.py` from Blender, or use Blender's command line:
   ```
   blender -b --python import_render.py -- path/to/cabinet-cycles.zip
   ```
   The script also accepts `--import-only` for pre-render validation. Do not execute an untrusted replacement of the script.
5. The script creates a fresh timestamped directory beside the ZIP, a separate `Cabinet_Cycles.blend`, `render_QA.json` and PNGs in `Renders/`. It never overwrites an existing master.

## Data handling and invariants
The live user state stays in the browser and locally downloaded ZIP. No scene/configuration upload is performed. Scene export restores physical wall opacity and ceiling visibility in the clone only, because transparency and hidden ceiling are viewer controls. All visible geometry is otherwise copied from the live scene; hidden catalog alternatives are excluded. Export stops for missing selected items, unsupported geometry, missing textures, a changed source snapshot, invalid GLBs, or write failures. Instance matrices are expanded into ordinary mesh nodes. GLB chunks and metadata have SHA-256 integrity records; the importer independently checks them and per-object world bounds. The source coordinate conversion is (x, -z, y), metres. Original node identities are stored as extras.

## Known technical limits
Three.js lighting is not measured photometry. Daylight is calibrated in Cycles using the existing window; visible point/spot fixtures retain the selected on/off state. GLB cannot represent every Three.js-specific shader or texture operation; warnings are recorded and must be reviewed before claiming full material fidelity. The website cannot automatically run arbitrary local executables. Use the local Blender/MCP import route. No generative reconstruction is performed.

## Test gates
- Verify the original page and new export dialog in an isolated browser.
- Verify selected IDs, visible groups, user storage and texture readiness.
- Validate all GLB files and the ZIP, then import independently.
- Verify camera placement, material fidelity and rendering against the source scene.
- Verify 4K PNG dimensions and visual quality.
- Verify direct delivery to the conversation.
- Test an alternate isolated configuration and catalogue/placement/color controls before deploying to production.

A structural or fixture test is not a full-room acceptance test. Do not mark the feature production-ready until the real-room gates pass.
