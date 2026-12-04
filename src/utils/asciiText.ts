// Pure ASCII character-art typography engine.
// Converts every sentence into structured multi-line ASCII character glyphs
// using '@', '#', '%', '*', '+', ':', '.' for crisp readability on mobile & desktop.

export interface AsciiGlyphCell {
  /** Column index within the line */
  col: number;
  /** Row index within the line */
  row: number;
  /** Character index within the source sentence (for per-letter reveal animations) */
  charIndex: number;
  /** ASCII character to draw */
  char: string;
  /** Relative brightness [0..1] */
  brightness: number;
  /** True if this is a soft outer aura character rather than core stroke */
  isAura: boolean;
}

export interface AsciiTextLine {
  cols: number;
  rows: number;
  cells: AsciiGlyphCell[];
  /** Character count of the original text slice in this line */
  textLength: number;
}

// 8-row proportional bitmap glyphs:
// Rows 0-1: ascenders / capitals
// Rows 2-6: lowercase x-height body
// Row 7:    lowercase descenders (g, j, p, q, y)
const GLYPHS: Record<string, string[]> = {
  ' ': [
    '   ',
    '   ',
    '   ',
    '   ',
    '   ',
    '   ',
    '   ',
    '   ',
  ],
  '.': [
    '  ',
    '  ',
    '  ',
    '  ',
    '  ',
    '##',
    '##',
    '  ',
  ],
  ',': [
    '  ',
    '  ',
    '  ',
    '  ',
    '  ',
    '##',
    ' #',
    '# ',
  ],
  '!': [
    '##',
    '##',
    '##',
    '##',
    '  ',
    '##',
    '##',
    '  ',
  ],
  '-': [
    '    ',
    '    ',
    '    ',
    '####',
    '    ',
    '    ',
    '    ',
    '    ',
  ],
  // Capitals
  E: [
    '#####',
    '#    ',
    '#    ',
    '#### ',
    '#    ',
    '#    ',
    '#####',
    '     ',
  ],
  S: [
    ' ####',
    '#    ',
    '#    ',
    ' ### ',
    '    #',
    '    #',
    '#### ',
    '     ',
  ],
  // Lowercase a-z
  a: [
    '     ',
    '     ',
    ' ### ',
    '    #',
    ' ####',
    '#   #',
    ' ####',
    '     ',
  ],
  b: [
    '#    ',
    '#    ',
    '#### ',
    '#   #',
    '#   #',
    '#   #',
    '#### ',
    '     ',
  ],
  c: [
    '     ',
    '     ',
    ' ####',
    '#    ',
    '#    ',
    '#    ',
    ' ####',
    '     ',
  ],
  d: [
    '    #',
    '    #',
    ' ####',
    '#   #',
    '#   #',
    '#   #',
    ' ####',
    '     ',
  ],
  e: [
    '     ',
    '     ',
    ' ### ',
    '#   #',
    '#####',
    '#    ',
    ' ####',
    '     ',
  ],
  f: [
    '  ##',
    ' #  ',
    '####',
    ' #  ',
    ' #  ',
    ' #  ',
    ' #  ',
    '    ',
  ],
  g: [
    '     ',
    '     ',
    ' ####',
    '#   #',
    '#   #',
    ' ####',
    '    #',
    ' ### ',
  ],
  h: [
    '#    ',
    '#    ',
    '#### ',
    '#   #',
    '#   #',
    '#   #',
    '#   #',
    '     ',
  ],
  i: [
    '##',
    '  ',
    '##',
    '##',
    '##',
    '##',
    '##',
    '  ',
  ],
  j: [
    '  ##',
    '    ',
    '  ##',
    '  ##',
    '  ##',
    '  ##',
    '# ##',
    ' ## ',
  ],
  k: [
    '#   ',
    '#   ',
    '#  #',
    '# # ',
    '##  ',
    '# # ',
    '#  #',
    '    ',
  ],
  l: [
    '##',
    '##',
    '##',
    '##',
    '##',
    '##',
    ' #',
    '  ',
  ],
  m: [
    '       ',
    '       ',
    '## ##  ',
    '# # # #',
    '# # # #',
    '# # # #',
    '#   # #',
    '       ',
  ],
  n: [
    '     ',
    '     ',
    '#### ',
    '#   #',
    '#   #',
    '#   #',
    '#   #',
    '     ',
  ],
  o: [
    '     ',
    '     ',
    ' ### ',
    '#   #',
    '#   #',
    '#   #',
    ' ### ',
    '     ',
  ],
  p: [
    '     ',
    '     ',
    '#### ',
    '#   #',
    '#   #',
    '#### ',
    '#    ',
    '#    ',
  ],
  q: [
    '     ',
    '     ',
    ' ####',
    '#   #',
    '#   #',
    ' ####',
    '    #',
    '    #',
  ],
  r: [
    '    ',
    '    ',
    '# ##',
    '##  ',
    '#   ',
    '#   ',
    '#   ',
    '    ',
  ],
  s: [
    '     ',
    '     ',
    ' ####',
    '#    ',
    ' ### ',
    '    #',
    '#### ',
    '     ',
  ],
  t: [
    ' #  ',
    ' #  ',
    '####',
    ' #  ',
    ' #  ',
    ' #  ',
    '  ##',
    '    ',
  ],
  u: [
    '     ',
    '     ',
    '#   #',
    '#   #',
    '#   #',
    '#   #',
    ' ####',
    '     ',
  ],
  v: [
    '     ',
    '     ',
    '#   #',
    '#   #',
    '#   #',
    ' # # ',
    '  #  ',
    '     ',
  ],
  w: [
    '       ',
    '       ',
    '#     #',
    '#  #  #',
    '#  #  #',
    ' # # # ',
    '  # #  ',
    '       ',
  ],
  x: [
    '     ',
    '     ',
    '#   #',
    ' # # ',
    '  #  ',
    ' # # ',
    '#   #',
    '     ',
  ],
  y: [
    '     ',
    '     ',
    '#   #',
    '#   #',
    '#   #',
    ' ####',
    '    #',
    ' ### ',
  ],
  z: [
    '     ',
    '     ',
    '#####',
    '   # ',
    '  #  ',
    ' #   ',
    '#####',
    '     ',
  ],
};

function getGlyph(ch: string): string[] {
  if (GLYPHS[ch]) return GLYPHS[ch];
  const lower = ch.toLowerCase();
  if (GLYPHS[lower]) return GLYPHS[lower];
  return GLYPHS[' '];
}

export interface BuildAsciiTextOptions {
  /** Scale factor: 1 = 8 rows per line, 2 = 16 rows per line (lush hero lettering) */
  scale?: 1 | 2;
  /** Extra column spacing between glyphs */
  letterSpacing?: number;
  /** Whether to add faint '.' / ':' aura characters along stroke edges */
  includeAura?: boolean;
}

/**
 * Converts a text string into an AsciiTextLine containing textured ASCII cells.
 */
export function buildAsciiTextLine(
  text: string,
  charIndexOffset = 0,
  options: BuildAsciiTextOptions = {}
): AsciiTextLine {
  const scale = options.scale ?? 1;
  const letterSpacing = options.letterSpacing ?? (scale === 2 ? 2 : 1);
  const includeAura = options.includeAura ?? true;

  const baseRows = 8;
  const rows = baseRows * scale;

  // Build raw boolean grid + track owning character index per column
  const colOwners: number[] = [];
  const rawGrid: boolean[][] = Array.from({ length: rows }, () => []);

  let currentCol = 0;
  for (let idx = 0; idx < text.length; idx++) {
    const ch = text[idx];
    const glyph = getGlyph(ch);
    const glyphCols = glyph[0].length;
    const scaledCols = glyphCols * scale;

    for (let sc = 0; sc < scaledCols; sc++) {
      const gc = Math.floor(sc / scale);
      colOwners[currentCol] = charIndexOffset + idx;
      for (let sr = 0; sr < rows; sr++) {
        const gr = Math.floor(sr / scale);
        rawGrid[sr][currentCol] = glyph[gr][gc] === '#';
      }
      currentCol++;
    }

    if (idx < text.length - 1) {
      for (let sp = 0; sp < letterSpacing; sp++) {
        colOwners[currentCol] = charIndexOffset + idx;
        for (let sr = 0; sr < rows; sr++) {
          rawGrid[sr][currentCol] = false;
        }
        currentCol++;
      }
    }
  }

  const cols = currentCol;
  const cells: AsciiGlyphCell[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const on = rawGrid[r][c];
      const owner = colOwners[c] ?? charIndexOffset;

      // Count orthogonal + diagonal neighbors for artistic ASCII shading
      let orthoNeighbors = 0;
      if (r > 0 && rawGrid[r - 1][c]) orthoNeighbors++;
      if (r < rows - 1 && rawGrid[r + 1][c]) orthoNeighbors++;
      if (c > 0 && rawGrid[r][c - 1]) orthoNeighbors++;
      if (c < cols - 1 && rawGrid[r][c + 1]) orthoNeighbors++;

      if (on) {
        let char = '#';
        let brightness = 0.92;
        if (orthoNeighbors >= 3) {
          char = (r + c) % 3 === 0 ? '@' : '#';
          brightness = 1.0;
        } else if (orthoNeighbors === 2) {
          char = (r + c) % 2 === 0 ? '#' : '%';
          brightness = 0.9;
        } else {
          char = (r + c) % 2 === 0 ? '*' : '+';
          brightness = 0.78;
        }

        cells.push({
          col: c,
          row: r,
          charIndex: owner,
          char,
          brightness,
          isAura: false,
        });
      } else if (includeAura && orthoNeighbors >= 1) {
        // Subtle dotted aura around strokes for authentic ASCII atmosphere
        if ((r + c) % 2 === 0) {
          cells.push({
            col: c,
            row: r,
            charIndex: owner,
            char: orthoNeighbors >= 2 ? ':' : '.',
            brightness: 0.24,
            isAura: true,
          });
        }
      }
    }
  }

  return {
    cols,
    rows,
    cells,
    textLength: text.length,
  };
}

/**
 * Generates an ASCII cursor block matching the line height (e.g., 8 or 16 rows).
 */
export function getAsciiCursorLines(scale: 1 | 2): string[] {
  if (scale === 2) {
    return [
      '  ',
      '  ',
      '  ',
      '  ',
      '  ',
      '  ',
      '  ',
      '  ',
      '  ',
      '  ',
      '  ',
      '  ',
      '@@',
      '##',
      '  ',
      '  ',
    ];
  }
  return [' ', ' ', ' ', ' ', ' ', '@', '#', ' '];
}
