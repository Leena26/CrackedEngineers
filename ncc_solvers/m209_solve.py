"""Hagelin M-209 simulator for the NCC challenge.

Settings from the challenge pack: start LONDON, lugs 1-0 2-0*2 0-3 0-5*3 0-6 2-4 3-6,
pins as printed, except that wheel 1 pin V must be active.
The ciphertext slips out of step twice (one stray letter near index 415 and another
near 525), so the machine runs one step behind from 416 and two steps behind from 526.
"""
from pathlib import Path

A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
WHEELS = [A, "ABCDEFGHIJKLMNOPQRSTUVXYZ", "ABCDEFGHIJKLMNOPQRSTUVX",
          "ABCDEFGHIJKLMNOPQRSTU", "ABCDEFGHIJKLMNOPQRS", "ABCDEFGHIJKLMNOPQ"]
PINS = ["FGIKOPRSUVWYZ",  # printed list + V
        "DFGKLMOTUY", "ADEFGIORTUVX", "ACFGHILMRSU", "BCDEFJKLPS", "EFGHIJLMNP"]
# The pin read by each wheel sits this many places after the letter shown in its window.
SENSE_OFFSET = [15, 14, 13, 12, 11, 10]
KEY = "LONDON"
LUGS = [(1, 0), (2, 0), (2, 0), (0, 3), (0, 5), (0, 5), (0, 5), (0, 6), (2, 4), (3, 6)]


def step_offset(i: int) -> int:
    """Correction for the two stray ciphertext letters."""
    if i >= 526:
        return -2
    if i >= 416:
        return -1
    return 0


def decrypt(ct: str, slips: bool = True) -> str:
    start = [WHEELS[w].index(KEY[w]) for w in range(6)]
    out = []
    for i, c in enumerate(ct):
        pos = i + (step_offset(i) if slips else 0)
        active = [WHEELS[w][(start[w] + pos + SENSE_OFFSET[w]) % len(WHEELS[w])] in PINS[w]
                  for w in range(6)]
        shift = sum(1 for a, b in LUGS if (a and active[a - 1]) or (b and active[b - 1]))
        out.append(A[(25 - A.index(c) + shift) % 26])  # Beaufort, reciprocal
    return "".join(out).replace("Z", " ")


if __name__ == "__main__":
    ct = (Path(__file__).parent / "m209_ciphertext.txt").read_text().strip().upper()
    print(decrypt(ct))
