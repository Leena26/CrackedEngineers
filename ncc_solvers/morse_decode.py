"""Decode morse.wav (8-bit mono PCM, 8 kHz) into two-digit groups, undo the reversal
(the whole digit string was sent backwards) and look each group up in the NCC codebook.

Usage: python3 morse_decode.py morse.wav
Timing: dot 0.24 s, dash 0.72 s, gap between digits 0.72 s, gap between groups 1.68 s.
"""
import sys
import wave

DIGITS = {"-----": 0, ".----": 1, "..---": 2, "...--": 3, "....-": 4,
          ".....": 5, "-....": 6, "--...": 7, "---..": 8, "----.": 9}

w = wave.open(sys.argv[1])
data = w.readframes(w.getnframes())
WIN = 80  # 10 ms windows at 8 kHz
on = [max(abs(x - 128) for x in data[i:i + WIN]) > 16 for i in range(0, len(data) - WIN, WIN)]

runs, cur, n = [], on[0], 0
for v in on:
    if v == cur:
        n += 1
    else:
        runs.append((cur, n)); cur, n = v, 1
runs.append((cur, n))

code, digits, groups = "", "", []
for tone, length in runs + [(False, 999)]:
    if tone:
        code += "-" if length > 48 else "."
    elif length > 48 and code:
        digits += str(DIGITS[code]); code = ""
    if not tone and length > 120 and digits:
        groups.append(digits); digits = ""

CODEBOOK = {
    2: "REMAINS", 3: "DECODED", 4: "AND", 5: "FALL", 6: "ARRIVED", 8: "CONTAIN", 9: "INITIALLY",
    10: "SIGNAL", 11: "COORDINATE", 12: "FINAL", 13: "TO", 14: "CODES", 15: "NO", 16: "FADE",
    17: "BEEN", 18: "WENT", 19: "INTELLIGENCE", 20: "ONE", 21: "MORSE", 23: "LINES", 24: "ONCE",
    25: "THEY", 26: "OPERATION", 28: "INSTRUCTION", 29: "BEFORE", 30: "MESSAGE", 31: "CHANGE",
    32: "ROUTINE", 33: "PASSAGE", 34: "IDENTITIES", 37: "THE", 40: "BEHIND", 43: "INTERCEPTED",
    44: "HAD", 45: "TRUTH", 47: "DESTROY", 49: "SURVIVES", 51: "MOMENTS", 54: "MILITARY",
    55: "FURTHER", 56: "APPEARED", 57: "READ", 58: "EMPIRES", 60: "NOT", 62: "BUT", 63: "AGENTS",
    64: "THIS", 66: "FOLLOWED", 68: "SIGNALS", 70: "PROTECT", 72: "OF", 73: "NETWORK",
    75: "BORDERS", 77: "NUMERICAL", 81: "IS", 82: "MOVEMENTS", 84: "TRANSMISSION", 86: "SECRETS",
    88: "OPERATIONS", 89: "REVEALED", 91: "CREATED", 92: "TRUST", 93: "CONCLUDED", 95: "SILENT",
    97: "ENEMY",
}

restored = [grp[::-1] for grp in groups[::-1]]  # the whole digit string was sent backwards
print("As transmitted:", " ".join(groups))
print("Restored      :", " ".join(restored))
print("Message       :", " ".join(CODEBOOK.get(int(x), f"[{x}]") for x in restored))
