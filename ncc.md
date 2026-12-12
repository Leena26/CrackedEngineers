# NCC Group track: solutions and explanations

This file has everything we submit for the three NCC challenges, and an explanation of how each one was solved, so that any of us can talk the judges through it.

| # | Challenge | Status | Flag (to confirm with NCC) |
|---|---|---|---|
| 1 | M-138-A strip cipher | Solved | `BLUEWORLDWARMDECEMBERSTAR` |
| 2 | M-209 cipher machine | Solved | `AND SIGNALS WHISPER THE UNSEEN NETWORK CONTINUES TO OPERATE` |
| 3 | Morse radio intercept | Solved | `EMPIRES FALL BORDERS CHANGE AND SECRETS FADE BUT THE TRUTH SURVIVES` |

The brief says to "submit the complete message and identify the corresponding flag", but it never shows a flag format. The flags above are our best reading; ask NCC staff how they want them.

The three messages tell one story. Message 1 says a hidden operation exists. Message 2 says a covert radio network carries it. Message 3 reveals the network's purpose: protecting agents behind enemy lines.

The code is in `ncc_solvers/` (see [How to run the solvers](#how-to-run-the-solvers)).

---

## 1. M-138-A strip cipher

### What to submit

**Flag:** `BLUEWORLDWARMDECEMBERSTAR` ("BLUE WORLD WAR M DECEMBER STAR")

**Plaintext:**

> SOMEWHERE BETWEEN THE BORDERS OF EAST AND WEST A SECRET WAS BURIED BENEATH LAYERS OF SILENCE. FOR YEARS INTELLIGENCE REPORTS HAD REFERRED TO AN OPERATION THAT OFFICIALLY NEVER EXISTED. ITS LOCATION WAS UNKNOWN, ITS PURPOSE CONCEALED, AND THOSE ASSIGNED TO PROTECT IT HAD DISAPPEARED WITHOUT A TRACE. AN INTERCEPTED FIELD REPORT RECOVERED FROM A FORGOTTEN INTELLIGENCE OUTPOST CONTAINED ONE SURVIVING PASSAGE: "WHERE SECRETS LIE, THE PAST IS NEVER TRULY SILENT. BENEATH THE SURFACE OF ORDINARY COMMUNICATIONS, A HIDDEN OPERATION WAITS TO BE DISCOVERED. LOOK BEYOND WHAT IS WRITTEN, FOR THE FIRST TRUTH IS RARELY THE WHOLE TRUTH." THE REPORT ENDED WITH A FINAL INSTRUCTION: "FIND THE SIGNAL. FOLLOW ITS TRAIL. THE NEXT MESSAGE WILL REVEAL WHAT WE COULD NOT SAY ALOUD."

### Background: what an M-138-A is

The M-138-A was a US strip cipher used in the Second World War and into the Cold War. It is a board holding paper strips, each printed with a row of letters. Each strip can slide left or right on its own. When every strip sits in the right position, the message can be read straight off the board. The secret key is how far each strip is shifted.

### What we were given

- A board of **25 strips** (rows), each **50 letters** long, with columns numbered 1 to 50 (page 3 of the challenge pack).
- The task: "arrange the strips … adjust each strip horizontally … align the strips to reveal the original message".

### How we solved it, step by step

1. **Work out the reading direction.** The message is written *down* the columns, top strip to bottom strip, one column after another. Reading across a row gives nonsense; reading down an aligned column gives 25 letters of English.
2. **Find the first column.** Look for a set of shifts that makes one column read as English from top to bottom. With these shifts, column 1 reads `SOMEWHEREBETWEENTHEBORDER`: S from strip 1, O from strip 2, M from strip 3, and so on.
3. **Check the alignment with the next column.** If a strip is shifted correctly, the letter to the right of its first letter belongs to column 2, and so on. With the same shifts, column 2 reads `SOFEASTANDWESTASECRETWASB` ("…BORDER**S OF EAST AND WEST A SECRET WAS B**…"), and column 3 continues `URIEDBENEATH…`. Every strip matched for 6 to 7 columns in a row, which is far beyond chance, so the alignment is confirmed.
4. **Read off the whole message.** Columns 1 to 25 hold the complete message (25 × 25 = 625 letters). Columns 26 to 50 are random filler letters.
5. **Find the flag.** On the printed board (page 3 of the pack), **column 8 is printed in red**. Reading that column top to bottom gives `BLUEWORLDWARMDECEMBERSTAR`. It is not part of the message, so it is the "corresponding flag" the brief asks for.

**Final shifts.** "Starting column" means: slide the strip so that this column is at the far left. The strips stay in the order given.

| Strip | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Starting column | 13 | 15 | 12 | 13 | 15 | 13 | 13 | 14 | 13 | 12 | 14 | 14 | 13 | 13 | 12 | 13 | 12 | 14 | 12 | 12 | 13 | 14 | 14 | 13 | 13 |

Strip positions wrap around: after column 50, a strip continues from column 1.

### If the judges ask

- **Why read downwards?** That is how a strip cipher works. Each strip contributes one letter to each line of the message, so the plaintext appears along a column once the strips are aligned.
- **How do you know the alignment is right and not a coincidence?** One shift per strip produces 25 readable columns at once. A wrong shift for any strip would put a wrong letter in every column of that row.
- **Did you change the strip order?** No. The order given was already correct; only the horizontal shifts were needed.

---

## 2. M-209 cipher machine

### What to submit

**Flag:** `AND SIGNALS WHISPER THE UNSEEN NETWORK CONTINUES TO OPERATE`. The message itself says this passage "appeared repeatedly in the decrypted records".

**Plaintext:**

> THE FIRST RECOVERED MESSAGE WAS ONLY THE BEGINNING. FOLLOWING THE COORDINATES HIDDEN WITHIN THE ORIGINAL REPORT, INTELLIGENCE ANALYSTS UNCOVERED EVIDENCE OF A COVERT COMMUNICATIONS NETWORK OPERATING ACROSS ENEMY TERRITORY. ITS PURPOSE WAS NOT SIMPLY TO EXCHANGE INFORMATION, BUT TO CONCEAL THE MOVEMENT OF SOMETHING FAR MORE IMPORTANT. A SECOND CLASSIFIED TRANSMISSION WAS RECOVERED FROM THE NETWORK. ITS CONTENTS REVEALED THAT THE OPERATION HAD BEEN ACTIVE FOR YEARS, WITH AGENTS COMMUNICATING THROUGH CAREFULLY DISGUISED RADIO SIGNALS. ONE PASSAGE APPEARED REPEATEDLY IN THE DECRYPTED RECORDS: "AND SIGNALS WHISPER THE UNSEEN NETWORK CONTINUES TO OPERATE." MESSAGES TRAVEL ACROSS BORDERS DISGUISED AS MEANINGLESS TRANSMISSIONS, WHILE THOSE LISTENING FOR THE TRUTH REMAIN UNAWARE OF WHAT THEY ARE HEARING. THE FINAL LINES CONTAINED A WARNING: "THE NETWORK IS STILL ACTIVE. ONE TRANSMISSION REMAINS. INTERCEPT IT BEFORE THE TRUTH DISAPPEARS."

### Background: how the M-209 works

The Hagelin M-209 was a portable US Army cipher machine from the Second World War and the Korean War. It has two main parts.

**1. Six pin wheels.**
- The wheels hold 26, 25, 23, 21, 19 and 17 letters.
- Each letter position on a wheel has a pin that is set either **active** or **inactive**. The pin settings are part of the key.
- After every letter, all six wheels advance one step.
- No two wheel sizes share a factor, so the pattern of active pins only repeats after 26 × 25 × 23 × 21 × 19 × 17 ≈ 101 million letters.
- **Sensing offset:** the pin the machine reads is not the letter shown in the wheel's window, but one a fixed number of places further round. That offset is 15, 14, 13, 12, 11 and 10 places for wheels 1 to 6. This is a standard M-209 detail that every simulator must include.

**2. The drum (or "cage") of bars.**
- Each bar can carry lugs set against one or two of the wheels.
- For each letter, a bar counts **+1** if any of its lugs faces a wheel whose current pin is active. A bar counts only once, even if both of its lugs match.
- The total over all bars is the **shift** (the key) for that letter.

**Encryption and decryption** are the same operation, so the machine is reciprocal:

```
plain = (25 − cipher + shift) mod 26      (A = 0, B = 1, …, Z = 25)
```

This is a Beaufort-type cipher. By convention the letter **Z** stands for a space in the plaintext, which is why the output has Zs where the gaps between words go.

### The settings we were given

| Setting | Value |
|---|---|
| Initial wheel setting | `LONDON` (wheel 1 starts at L, wheel 2 at O, and so on) |
| Drum lugs | `1-0 2-0*2 0-3 0-5*3 0-6 2-4 3-6` |
| Pins (active letters per wheel) | `FGIKOPRSUWYZ`, `DFGKLMOTUY`, `ADEFGIORTUVX`, `ACFGHILMRSU`, `BCDEFJKLPS`, `EFGHIJLMNP` |
| Ciphertext | 792 letters |

How to read the lug notation:
- `1-0` is one bar with a lug against wheel 1 only.
- `2-0*2` is two such bars against wheel 2.
- `0-5*3` is three bars against wheel 5.
- `2-4` is one bar with lugs against both wheel 2 and wheel 4.

That gives 10 bars in total. Written as a formula, the shift is:

```
shift = w1 + 2·w2 + w3 + 3·w5 + w6 + (w2 OR w4) + (w3 OR w6)
```

Here `wN` is 1 if wheel N's sensed pin is active and 0 otherwise.

### How we solved it, step by step

1. **Build the simulator** in Python (`ncc_solvers/m209_solve.py`), as the brief allows. It uses the wheel sizes, the sensing offsets, the start position LONDON, the lugs and the pins exactly as printed, with all wheels stepping once per letter.
2. **First run.** The start of the output was clearly English: `THEFIRSTRECOVEREDMESSAGE…`. That confirmed the machine model and the settings were basically right.
3. **Fix a pin.** Some letters came out wrong at regular gaps of **26 letters**. Wheel 1 is the only wheel with 26 positions, so one of its pins had to be wrong. Our program tried switching each pin on or off and kept any change that made the text more like English. Switching **wheel 1, pin V, to active** fixed all of those letters. The printed pin list for wheel 1 is missing the V.
4. **Fix two slips.** At about **letter 416** the output suddenly turned to nonsense everywhere at once. A wrong pin cannot do that; it only damages every 17th to 26th letter. When everything breaks at once, the machine and the ciphertext have fallen **out of step**. Decrypting from that point as if the machine were **one step behind** gave readable text again. At about **letter 526** the same thing happened once more, fixed by running **two steps behind**. In other words, the ciphertext contains **two stray extra letters**, probably typing errors when the challenge was made. Our program finds both slip points itself by checking which position gives the most English-like text.
5. **Read the message.** Replace each `Z` with a space and add punctuation.
6. **Tidy up.** A few single letters are still wrong, for example `PUROPSE` for PURPOSE, `CONCEAWIHE` for CONCEAL THE, and `UFYSEEN` for UNSEEN. They are most likely typing errors in the supplied ciphertext. The context makes each word obvious, and the plaintext above uses the corrected words.

### If the judges ask

- **Why do the wheels have different sizes?** So the key stream almost never repeats, which makes the cipher much harder to break.
- **How did you know which pin was wrong?** The errors repeated every 26 letters, and only wheel 1 has 26 positions. Switching its V pin on removed every one of those errors.
- **Did you change the ciphertext?** No. We entered it exactly as supplied, as the brief asks. We only allowed the machine position to fall behind at the two points where the ciphertext has an extra letter.
- **What is Z?** The M-209 had no space key, so operators typed Z between words.

---

## 3. Morse radio intercept

### What to submit

**Flag:** `EMPIRES FALL BORDERS CHANGE AND SECRETS FADE BUT THE TRUTH SURVIVES`. This is the "final passage" quoted in the message. The other possible flag is the operation name, `OPERATION SILENT SIGNAL`.

**Plaintext:**

> THE FINAL TRANSMISSION ARRIVED MOMENTS BEFORE THE NETWORK WENT SILENT. THE INTERCEPTED MORSE SIGNALS INITIALLY APPEARED TO CONTAIN ROUTINE NUMERICAL CODES, BUT ONCE DECODED THEY REVEALED TRUTH: THE NETWORK HAD BEEN CREATED NOT TO COORDINATE MILITARY OPERATIONS, BUT TO PROTECT THE IDENTITIES AND MOVEMENTS OF INTELLIGENCE AGENTS BEHIND ENEMY LINES. THE FINAL PASSAGE READ: "EMPIRES FALL, BORDERS CHANGE AND SECRETS FADE, BUT THE TRUTH SURVIVES." THE TRUTH REMAINS. ONE FINAL INSTRUCTION FOLLOWED: OPERATION SILENT SIGNAL IS CONCLUDED. DESTROY THIS MESSAGE. TRUST NO FURTHER TRANSMISSION.

### The short version

1. Listen to the audio and write down the Morse: it is all digits, sent in pairs, which gives 84 two-digit groups.
2. The sender wrote the whole string of digits backwards before sending it. Reverse the whole string to get the real numbers back.
3. Look up each number in NCC's codebook to get a word. The 84 words, in order, are the message.

The rest of this section explains each step in detail.

### Background

**Morse code** sends each character as a pattern of short tones (dots) and long tones (dashes). The timing follows a fixed rule built on one "unit":

| Element | Length |
|---|---|
| Dot | 1 unit |
| Dash | 3 units |
| Silence between dots and dashes of one character | 1 unit |
| Silence between characters | 3 units |
| Silence between words (here: between groups) | 7 units |

**Numbers stations** were Cold War radio stations that broadcast long lists of digits, often in Morse. A listener without the key hears only numbers. An agent with the right **codebook** turns each number into a word.

**A codebook** is a list that pairs numbers with whole words. It differs from a cipher, which changes individual letters. Here every word of the message becomes one two-digit number, for example THE = 37 and NETWORK = 73.

### The two layers ("enciphered twice")

The brief says the message "has been subjected to a two-stage encipherment process". This is what the sender did, shown on the first three words:

| Step | Result |
|---|---|
| Plain message | THE FINAL TRANSMISSION … |
| 1. Codebook: each word becomes a number | 37 12 84 … |
| Join everything into one long digit string | 371284… |
| 2. Write the whole string backwards | …482173 |
| Split into pairs and send in Morse | … 48 21 73 |

So the transmission **ends** with `48 21 73`, and those three groups hide THE FINAL TRANSMISSION. To decrypt, we do the same steps in the opposite order: read the Morse, reverse the whole digit string, then look up the numbers.

### What we were given

- `morse.wav`: a recording of about 12.6 minutes. It is 8-bit mono audio at 8,000 samples per second, holding a single tone that switches on and off.
- The "Codebook Reference" sheet from NCC: 65 numbered words such as `02 Remains`, `37 The`, `73 Network` and `97 Enemy`. NCC handed this out separately; it is not in the challenge PDF.

### Step 1: Turn the audio into dots, dashes and gaps

You could do this by ear in Audacity, but 12 minutes of Morse is slow and easy to get wrong by hand, so we measured it with a short Python script (`ncc_solvers/morse_decode.py`):

1. **Cut the audio into 10-millisecond slices** (80 samples each).
2. **Mark each slice as tone or silence.** 8-bit audio stores silence as the value 128. If any sample in a slice is more than 16 away from 128, the tone is on.
3. **Measure how long each tone and each silence lasts** by counting slices in a row. Only five lengths occur in the whole recording, which confirms clean Morse with a unit of 0.24 seconds:

   | What we measured | Length | Units | Meaning |
   |---|---|---|---|
   | Short tone (432 of them) | 0.24 s | 1 | dot `.` |
   | Long tone (408 of them) | 0.72 s | 3 | dash `-` |
   | Short silence | 0.24 s | 1 | gap inside one digit |
   | Medium silence | 0.72 s | 3 | gap between the two digits of a group |
   | Long silence (83 of them) | 1.68 s | 7 | gap between groups |

   There are 83 long gaps between groups, so there are **84 groups**. A tone longer than 0.48 s counts as a dash, and anything shorter as a dot.

### Step 2: Turn dots and dashes into digits

Every Morse digit has exactly five symbols. The pattern is easy to remember: the number of dots counts up from the left for 1–5, and the number of dashes counts up for 6–0.

| Digit | Morse | Digit | Morse |
|---|---|---|---|
| 1 | `.----` | 6 | `-....` |
| 2 | `..---` | 7 | `--...` |
| 3 | `...--` | 8 | `---..` |
| 4 | `....-` | 9 | `----.` |
| 5 | `.....` | 0 | `-----` |

**Worked example:** the very last group in the recording sounds like:

```
dash dash dot dot dot   (pause)   dot dot dot dash dash
   - - . . .                        . . . - -
       7                                3          →  group "73"
```

Decoding the whole recording gives these 84 groups, **in the order they were sent**:

```
48 55 51 29 03 46 74 39 18 01 59 62 66 82 21 02 20 54 73 94 54 73 26 61
68 40 13 57 50 85 75 33 21 73 32 79 04 36 91 27 28 40 43 73 07 31 26 88
45 11 31 06 19 71 44 37 73 54 98 52 30 42 26 41 77 23 80 31 65 90 86 12
34 73 59 81 37 73 92 15 60 48 21 73
```

We ran the decoder twice, and the PowerShell decoder already in the repo gave the same 84 groups, so the transcription is reliable.

### Step 3: Undo the reversal

The brief says the original sequence was "reversed prior to transmission". We tested the two possible meanings against the codebook:

**Option A: reverse only the order of the groups.** The groups would start `73 21 48 60 15 …`.
- **24 of the 84 groups do not exist in the codebook**, among them 01, 07, 27, 36, 48, 59, 90 and 98.
- The groups that do exist give nonsense: "NETWORK MORSE ? NOT NO TRUST NETWORK THE …".
- So this is wrong.

**Option B: reverse the whole digit string.** That reverses both the order of the groups and the two digits inside each group:

```
last groups sent:     … 48   21   73
reversed:               37   12   84 …
words:                 THE FINAL TRANSMISSION
```

- **All 84 groups exist in the codebook.**
- The words form clear, grammatical English from start to finish.
- So this is the correct reading.

The odds of all 84 groups landing on the 65 numbers in the codebook by chance are tiny, especially when Option A misses 24 of them. Together with the readable result, this is strong proof.

Restored codes, **in reading order**:

```
37 12 84 06 51 29 37 73 18 95 37 43 21 68
09 56 13 08 32 77 14 62 24 03 25 89 45 37
73 44 17 91 60 13 11 54 88 62 13 70 37 34
04 82 72 19 63 40 97 23 37 12 33 57 58 05
75 31 04 86 16 62 37 45 49 37 45 02 20 12
28 66 26 95 10 81 93 47 64 30 92 15 55 84
```

### Step 4: Look up every code in the codebook

Each code is one word. The full lookup, in order:

<details>
<summary>All 84 codes and their words (click to expand)</summary>

| # | Code | Word |
|---|---|---|
| 1 | 37 | THE |
| 2 | 12 | FINAL |
| 3 | 84 | TRANSMISSION |
| 4 | 06 | ARRIVED |
| 5 | 51 | MOMENTS |
| 6 | 29 | BEFORE |
| 7 | 37 | THE |
| 8 | 73 | NETWORK |
| 9 | 18 | WENT |
| 10 | 95 | SILENT |
| 11 | 37 | THE |
| 12 | 43 | INTERCEPTED |
| 13 | 21 | MORSE |
| 14 | 68 | SIGNALS |
| 15 | 09 | INITIALLY |
| 16 | 56 | APPEARED |
| 17 | 13 | TO |
| 18 | 08 | CONTAIN |
| 19 | 32 | ROUTINE |
| 20 | 77 | NUMERICAL |
| 21 | 14 | CODES |
| 22 | 62 | BUT |
| 23 | 24 | ONCE |
| 24 | 03 | DECODED |
| 25 | 25 | THEY |
| 26 | 89 | REVEALED |
| 27 | 45 | TRUTH |
| 28 | 37 | THE |
| 29 | 73 | NETWORK |
| 30 | 44 | HAD |
| 31 | 17 | BEEN |
| 32 | 91 | CREATED |
| 33 | 60 | NOT |
| 34 | 13 | TO |
| 35 | 11 | COORDINATE |
| 36 | 54 | MILITARY |
| 37 | 88 | OPERATIONS |
| 38 | 62 | BUT |
| 39 | 13 | TO |
| 40 | 70 | PROTECT |
| 41 | 37 | THE |
| 42 | 34 | IDENTITIES |
| 43 | 04 | AND |
| 44 | 82 | MOVEMENTS |
| 45 | 72 | OF |
| 46 | 19 | INTELLIGENCE |
| 47 | 63 | AGENTS |
| 48 | 40 | BEHIND |
| 49 | 97 | ENEMY |
| 50 | 23 | LINES |
| 51 | 37 | THE |
| 52 | 12 | FINAL |
| 53 | 33 | PASSAGE |
| 54 | 57 | READ |
| 55 | 58 | EMPIRES |
| 56 | 05 | FALL |
| 57 | 75 | BORDERS |
| 58 | 31 | CHANGE |
| 59 | 04 | AND |
| 60 | 86 | SECRETS |
| 61 | 16 | FADE |
| 62 | 62 | BUT |
| 63 | 37 | THE |
| 64 | 45 | TRUTH |
| 65 | 49 | SURVIVES |
| 66 | 37 | THE |
| 67 | 45 | TRUTH |
| 68 | 02 | REMAINS |
| 69 | 20 | ONE |
| 70 | 12 | FINAL |
| 71 | 28 | INSTRUCTION |
| 72 | 66 | FOLLOWED |
| 73 | 26 | OPERATION |
| 74 | 95 | SILENT |
| 75 | 10 | SIGNAL |
| 76 | 81 | IS |
| 77 | 93 | CONCLUDED |
| 78 | 47 | DESTROY |
| 79 | 64 | THIS |
| 80 | 30 | MESSAGE |
| 81 | 92 | TRUST |
| 82 | 15 | NO |
| 83 | 55 | FURTHER |
| 84 | 84 | TRANSMISSION |

</details>

Read in order, the words give the plaintext. We added only punctuation; no words were added or changed.

Points worth noticing:
- **37 (THE)** is the most common code; it appears 8 times. 73 (NETWORK) is the same digits reversed, which is why the reversal is easy to get wrong.
- **45 (TRUTH)**, **12 (FINAL)** and **62 (BUT)** each appear three times, which fits the theme of the message.
- One codebook entry was hard to read on the photo of the sheet. We read it as **81 = IS**, which gives "OPERATION SILENT SIGNAL IS CONCLUDED". If it were 87, the code 81 would have no word at all, so 81 is the right reading.

### Step 5: Read and punctuate the message

Splitting the 84 words at natural sentence breaks gives the plaintext at the top of this section. Its key points:

- The network was **not** for military operations. It existed to **protect the identities and movements of agents behind enemy lines**, which is the "personnel … behind enemy lines" the brief told us to watch for.
- The final passage, "**Empires fall, borders change and secrets fade, but the truth survives**", is the flag candidate.
- The closing orders, "Operation Silent Signal is concluded. Destroy this message. Trust no further transmission", end the whole story that began in message 1.

### How the decoder script works

`python3 ncc_solvers/morse_decode.py morse.wav` runs every step above and prints three lines:

1. **As transmitted:** the 84 groups in the order heard.
2. **Restored:** the groups after reversing the whole digit string.
3. **Message:** each restored group looked up in the codebook.

Inside the script:
- `on = [...]` is Step 1: one True/False value per 10 ms slice.
- The `runs` loop measures how long each tone and silence lasts.
- The second loop is Step 2. Tones over 0.48 s become dashes. A silence over 0.48 s ends a digit, and a silence over 1.2 s ends a group.
- `restored = [grp[::-1] for grp in groups[::-1]]` is Step 3. `groups[::-1]` reverses the group order, and `grp[::-1]` flips the two digits inside each group.
- `CODEBOOK` is NCC's sheet typed in, and the last line is Step 4.

### If the judges ask

- **How did you read the Morse?** We measured how long each tone and silence lasts in 10 ms slices. There are only two tone lengths (dot 0.24 s, dash 0.72 s) and three silence lengths (0.24 s, 0.72 s and 1.68 s, which separates groups). Those are the standard 1 : 3 : 7 Morse ratios.
- **Why two digits per group?** The 1.68 s silences split the recording into groups, and each group contains exactly two five-symbol digits.
- **How did you know which way to reverse it?** We tested both meanings. Reversing only the group order left 24 groups with no codebook entry. Reversing the whole digit string made all 84 groups match and produced clear English.
- **Why would a sender reverse the digits?** It is a cheap second layer. Someone who steals the codebook but doesn't know about the reversal still gets nonsense, and the reversal also hides the order of the words.
- **Why is this stronger than a letter cipher?** Each number stands for a whole word, so there are no letter frequencies to analyse. Without the codebook, the numbers carry almost no information.
- **What was the codebook's role?** It was the key. NCC supplied it as a separate printed sheet, the "Codebook Reference" from the Intelligence Correspondence Officer Manual.

---

## How to run the solvers

From the repository root:

```bash
python3 ncc_solvers/m138_solve.py              # M-138-A: aligned plaintext + red-column flag
python3 ncc_solvers/m209_solve.py              # M-209: full decrypted message
python3 ncc_solvers/morse_decode.py morse.wav  # Morse: groups, restored order and decoded message
```

Notes:
- `m138_board.txt` was typed in from a photo of the board, so a few letters in the M-138-A output are misread. The plaintext in this file is the corrected version.
- `morse.wav` is not in the repository; pass the path to your downloaded copy.
