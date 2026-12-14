# Scope decisions — The expanded Ring ship reuses its one canvas, and 0.1.10 is code only (issue #7464)

_Recorded 2026-12-13 · issue #7464._

- **The expanded ship is the same canvas moved into a `Modal` with `placement="full"`.** One WebGL context serves the ring and the full page, so expanding never reloads the hull. The `Modal` brings Escape, the Back gesture and focus return, and its `full` placement asks for native fullscreen on its inner layer, not the `<dialog>` itself, which the Fullscreen API refuses.
- **eve-ship-hologram 0.1.10 changes code only.** (0.1.9 had a shader name clash and draws nothing; never pin it.) No file format changed, so `hologram-skins/v4` keeps the 0.1.8 build and needs no rebuild or upload.
- **The canvas is capped at 2048 × 1280 pixels in all, unmeasured on a phone.** That is about 126 MB of 4× MSAA light buffer on a full desktop screen. A 390 × 844 phone draws 780 × 1688 under the cap. Lower it if a phone measurement shows strain.
