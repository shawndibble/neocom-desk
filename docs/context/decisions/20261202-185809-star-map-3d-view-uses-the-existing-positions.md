# Scope decisions — Star Map 3D view uses the existing positions file and drops baked layers (issue #6899)

_Recorded 2026-12-02 · issue #6899._

- **3D reads `systemPositions.json`, no bake change.** The Jump Drive Range's file already
  holds every drawn system's true x/y/z (234 KB), so `starMap.json` stays as it is and 3D
  loads the file on first use. Relaxes "Systems use the SDE's position2D" for the 3D view only.
- **3D drops what is baked from flat positions:** heat clouds, region shading and the Sov
  holder influence tint. Dots, glows, layer colours, the selection, overlays and the panel
  stay. Re-baking per turn costs too much on a canvas without WebGL.
- **Orthographic, no idle spin, New Eden only.** A region view is always flat; the toggle
  shows 3D disabled there with the reason.
- **No disc round each dot.** Region shading is the zoomed-out bitmap only and fades out as you
  zoom in, in 2D too (owner request).
