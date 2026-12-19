# Materials layouts

Owner request (no issue). The Build Plan Materials panel keeps its Sections layout and gains Tree and Run order views, picked with a switch in the panel and remembered per browser. The design was explored as a public artifact first; what shipped differs from it in the Tree (per-parent copies, a caret that only folds, Buy instead and Build instead as separate links) and in Run order (a board, one column per stage). The screenshots in `implemented/` come from a throwaway e2e spec with a seeded Rattlesnake plan and mocked prices.

| Desktop | Phone |
|---|---|
| ![Sections](implemented/sections_1440.png) | ![Sections](implemented/sections_390.png) |
| ![Tree](implemented/tree_1440.png) | ![Tree](implemented/tree_390.png) |
| ![Run order](implemented/run-order_1440.png) | ![Run order](implemented/run-order_390.png) |

One hand pick, shown in each view (the Build Strategy select reads Custom):

| Desktop | Phone |
|---|---|
| ![Tree](implemented/tree-manual-choice_1440.png) | ![Tree](implemented/tree-manual-choice_390.png) |
| ![Sections](implemented/sections-manual-choice_1440.png) | ![Sections](implemented/sections-manual-choice_390.png) |
| ![Run order](implemented/run-order-manual-choice_1440.png) | ![Run order](implemented/run-order-manual-choice_390.png) |

Reactions off locks reaction items to buy, with the reason shown:

| Desktop | Phone |
|---|---|
| ![Tree](implemented/tree-reactions-off_1440.png) | ![Tree](implemented/tree-reactions-off_390.png) |
