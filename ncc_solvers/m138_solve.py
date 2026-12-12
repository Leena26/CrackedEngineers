"""M-138-A strip cipher: align the 25 strips and read the plaintext down the columns.

m138_board.txt holds the 25 strips (50 letters each), transcribed from a photo of the
printed board; a few cells are misread, so some letters of the output are wrong.
"""
from pathlib import Path

rows = [l.strip() for l in (Path(__file__).parent / "m138_board.txt").read_text().splitlines() if l.strip()]

# Starting column (1-based) for each strip. Found by aligning the strips so that
# column 1 reads SOMEWHERE BETWEEN THE BORDER... and the following columns stay readable.
START = [13, 15, 12, 13, 15, 13, 13, 14, 13, 12, 14, 14, 13,
         13, 12, 13, 12, 14, 12, 12, 13, 14, 14, 13, 13]

WIDTH = 50
MESSAGE_COLUMNS = 25  # columns 26-50 are filler

columns = ["".join(rows[r][(START[r] - 1 + j) % WIDTH] for r in range(len(rows)))
           for j in range(WIDTH)]

print("Plaintext (columns 1-25):")
print("".join(columns[:MESSAGE_COLUMNS]))
print("\nFlag candidate (red column 8 of the board, top to bottom):")
print("".join(r[7] for r in rows))
