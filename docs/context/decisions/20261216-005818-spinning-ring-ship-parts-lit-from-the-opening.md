# Spinning ring-ship parts are lit from the opening (hologram v0.1.29)

Issue #7529. Spun surfaces (bone > 0) used a key light, sky ambient and baked occlusion fixed to the rest pose, so they went black as they turned. The library now gives them constant key, fixed-direction ambient and an occlusion floor. Pin bumped v0.1.28 → v0.1.29. Viewer-only; no data upload. Not checked: Windows Chrome (D3D11).
