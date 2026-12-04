import type { ComponentType } from 'react';
import { addGlyph, hasGlyph } from './canvasGlyph';

export function GlyphSource({ icon: Glyph }: { icon: ComponentType }) {
  return (
    <span
      hidden
      ref={(host) => {
        if (host && !hasGlyph(Glyph)) addGlyph(Glyph, host);
      }}
    >
      <Glyph />
    </span>
  );
}
