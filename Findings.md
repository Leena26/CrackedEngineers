# NCC SpyHack: cipher challenge solutions

Two English messages were reconstructed. For the third, the Morse transcription is verified, but the numerical codebook is missing. Punctuation and word spacing in the first two messages are editorial; neither passage establishes an exact submission flag.

## 1. M-138-A strip cipher

**Method.** Read the board on page 3 as horizontal strips. Slide the rows relative to one another and read **down** each aligned column, then continue from the top of the next column. One way to check the alignment is the opening: the first column reads approximately **SOMEWHERE BETWEEN THE BORDER**, and the next column supplies the **S** of **BORDERS**. The unshifted column beginning **BLUE WORLD** is not the recovered message.

**Reconstructed plaintext:**

> Somewhere between the borders of East and West, a secret was buried beneath layers of silence. For years, intelligence reports had referred to an operation that officially never existed. Its location was unknown, its purpose concealed, and those assigned to protect it had disappeared without a trace.
>
> An intercepted field report recovered from a forgotten intelligence outpost contained one surviving passage: “Where secrets lie, the past is never truly silent. Beneath the surface of ordinary communications, a hidden operation waits to be discovered. Look beyond what is written, for the first truth is rarely the whole truth.”
>
> The report ended with a final instruction: “Find the signal. Follow its trail. The next message will reveal what we could not say aloud.”

The passage is a readable reconstruction from the strips, not a letter-perfect transcription of every cell.

## 2. M-209 cipher machine

**Method.** The [M-209 simulator](./M209.ps1) uses the page 5 ciphertext, the starting wheel setting **LONDON**, and the supplied pin and lug arrangements. It counts each engaged drum bar once per character and advances all six wheels after each letter.

**Reconstructed plaintext:**

> The first recovered message was only the beginning. Following the coordinates hidden within the original report, intelligence analysts uncovered evidence of a covert communications network operating across enemy territory. Its purpose was not simply to exchange information, but to conceal the movement of something far more important.
>
> A second classified transmission was recovered from the network. Its contents revealed that the operation had been active for years, with agents communicating through carefully disguised radio signals. One passage appeared repeatedly in the decrypted records: “And signals whisper the unseen network continues to operate.” Messages travel across borders disguised as meaningless transmissions, while those listening for the truth remain unaware of what they are hearing.
>
> The final lines contained a warning: “The network is still active. One transmission remains. Intercept it before the truth disappears.”

**Verification limits.** The simulator retains the settings as printed; its raw output is not identical to the passage above. Treating the first wheel’s V pin as active corrects a recurring one-letter discrepancy every 26 characters. Farther in, using wheel positions one step and then two steps behind the nominal position restores readable text. Apparent spelling errors were normalized. The words **and signals whisper** are visible, but their punctuation and status as a possible clue are uncertain.

## 3. Morse radio intercept

**Method.** The [Morse decoder](./Morse.ps1) distinguishes 0.24-second dots from 0.72-second dashes. The 1.68-second silences separate two-digit groups. Two independent decoding passes yielded the same 84 groups. As instructed, reverse the order of the **groups**, not the digits inside each group: the transmission ends in **48 21 73**, so lookup begins **73 21 48**.

**Verified codebook lookup sequence** (line breaks are for readability):


    73 21 48 60 15 92 73 37 81 59 73 34 12 86
    90 65 31 80 23 77 41 26 42 30 52 98 54 73
    37 44 71 19 06 31 11 45 88 26 31 07 73 43
    40 28 27 91 36 04 79 32 73 21 33 75 85 50
    57 13 40 68 61 26 73 54 94 73 54 20 02 21
    82 66 62 59 01 18 39 74 46 03 29 51 55 48

The challenge PDF and opening slides refer to a numerical codebook, but neither supplies the number-to-phrase mapping. Without it, the English plaintext and any final flag cannot be verified.
