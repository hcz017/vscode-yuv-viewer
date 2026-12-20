# Manual verification checklist

## Local

- [ ] Open `.nv12` / `.nv21` / `.yv12` / `.i420` / `.p010` / `.yuv` files via Custom Editor
- [ ] Filename `1920x1080` populates W/H automatically
- [ ] File without WxH but known size (e.g. exact 720p NV12) infers resolution
- [ ] Unknown size shows warning and requires manual W/H + Apply
- [ ] Change format dropdown (e.g. NV12 → NV21) and Apply; colors update without reload
- [ ] Change matrix BT601 ↔ BT709; colors update
- [ ] Stride larger than width renders without crash; size mismatch warning appears when expected
- [ ] Wheel zoom (cursor-centered), drag pan, Fit, 100%
- [ ] Probe shows `(x,y)`, YUV, BGR

## Compare

- [ ] Compare entry available in the editor title bar (icon), the left pane **Compare** button, and the Command Palette
- [ ] Selecting two YUV files in the Explorer shows **YUV: Compare Selected Files**; it opens both in compare mode (clicked file on the left)
- [ ] **YUV: Compare With...** loads second image on the right
- [ ] Pan/zoom syncs by default
- [ ] Uncheck **Sync zoom** on one side; that side zooms independently; pan still syncs
- [ ] **Hold A/B**: press and hold shows right image on the left pane; release restores left (viewport zoom preserved)

## Remote SSH

- [ ] Open a YUV file on a Remote-SSH workspace
- [ ] Compare two remote files
- [ ] Oversized file (> `yuvViewer.maxFileSizeMB`) is rejected with a clear error
