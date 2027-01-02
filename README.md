# The TUP: The Tiny USB Proxy

**Record a macro on any key of your USB keyboard, with a small box that you can build yourself.**

[![A laptop and a keyboard, connected through a very small box](docs/img/hero.webp)](https://jespino.github.io/the-tup/)

Connect it between a keyboard and a computer. Keys pass through as always, until
you record a macro on one of them. There is nothing to install on the computer.

**[Website](https://jespino.github.io/the-tup/)** · **[Record a macro](#record-a-macro)** · **[Build your own](#build-your-own)** · **[Limits](#limits)**

## Record a macro

<table>
<tr>
<th width="25%">1. Press button B</th>
<th width="25%">2. Choose a key</th>
<th width="25%">3. Type the macro</th>
<th width="25%">4. Press B again</th>
</tr>
<tr>
<td align="center" valign="top"><img src="docs/img/readme/step-1.svg" width="200" alt="Box with button B pressed and a red light"><br>It is on the TUP. The light turns red</td>
<td align="center" valign="top"><img src="docs/img/readme/step-2.svg" width="200" alt="Box with a blinking red light"><br>The light blinks. The computer does not receive this key</td>
<td align="center" valign="top"><img src="docs/img/readme/step-3.svg" width="200" alt="Box with a blinking red light"><br>The computer receives these keys, so you see what you do</td>
<td align="center" valign="top"><img src="docs/img/readme/step-4.svg" width="200" alt="Box with button B pressed and a green light"><br>The light turns green for a moment: the macro is saved</td>
</tr>
</table>

B is the BOOT button of the board. From now on, the key that you chose types the macro.

| To do this | Do this |
|---|---|
| Replace a macro | Record another one on the same key |
| Remove a macro | Press button B, press the key, and press button B again without typing anything |
| Cancel | Press button B twice, without choosing a key |

A yellow light means that the macro was not saved, usually because it is too long.

> [!WARNING]
> Macros are not encrypted. Do not record passwords: anyone with the box can type
> or read them.

<details>
<summary><b>How macros work in detail</b></summary>

- The key can have modifiers: a macro on Ctrl+F1 does not change F1. Left and
  right modifiers are different. A modifier alone cannot run a macro.
- Macros do not run other macros, nor while you are recording.
- A macro is typed as fast as the computer reads it, but pauses of more than
  0.2 seconds are kept, up to 5 seconds. If a combination opens something, such
  as a launcher, wait until you see it before you type.
- A macro runs once, even if you hold the key.
- Macros are stored in the flash memory. They survive power cuts and firmware
  updates.

</details>

## An example: one key for each app

<img src="docs/img/numpad.webp" width="380" alt="A numeric keypad with stickers of free software applications on its keys">

Put a sticker on each key of a numeric keypad, and open your applications with one
press. <sub>[Logo credits](docs/img/CREDITS.md)</sub>

**First, record the macros with a full-size keyboard.** Connect a USB keyboard that has a
number pad to the TUP. Its number pad sends the same keys as the small
keypad. For GIMP, for example:

1. Press button B on the TUP.
2. Press <kbd>4</kbd> on the number pad, the key with the GIMP sticker.
3. Open the launcher of your system (see the table) and wait until you see it.
4. Type `gimp` and press <kbd>Enter</kbd>.
5. Press button B on the TUP again. Do the same for each application.

**Then, connect the keypad** to the box instead of the keyboard. The macros are saved in
the box, so its keys already work.

| System | Launcher |
|---|---|
| **Windows** | <kbd>Win</kbd> |
| **macOS** | <kbd>Cmd</kbd> <kbd>Space</kbd> |
| **Linux: GNOME or KDE** | <kbd>Win</kbd> |
| **Linux: i3 or Sway** | <kbd>Win</kbd> <kbd>D</kbd>, or <kbd>Alt</kbd> <kbd>D</kbd> in some configurations |

On a PC keyboard, Cmd is the Windows key.

## Build your own

### Parts to buy

| Qty | Part | What to check |
|:---:|---|---|
| 1 | [Seeed Studio XIAO RP2040](https://www.seeedstudio.com/XIAO-RP2040-v1-0-p-5026.html) **or** [Waveshare RP2040-Zero](https://www.waveshare.com/rp2040-zero.htm) | Without soldered pins ("without header"), or it does not fit in the case |
| 1 | USB-A female breakout board with 4 pins | 17.5 × 16.5 mm, with two 3 mm holes 12 mm apart. Shops have many sizes: for another one, [change the case](#print-the-case) |
| 4 | Thin wires of about 5 cm | 28 AWG or similar, in different colours |
| 2 | M3 × 12 mm screws | Countersunk head |
| 17&nbsp;g | Filament | PLA or PETG |

You also need a soldering iron, a screwdriver, a USB-C **data** cable and a 3D printer, or
someone who has one.

### Choose your board

| | [Seeed Studio XIAO RP2040](https://wiki.seeedstudio.com/XIAO-RP2040/) | [Waveshare RP2040-Zero](https://www.waveshare.com/wiki/RP2040-Zero) |
|---|:---:|:---:|
| **Case** | [<img src="docs/img/readme/case-xiao.webp" width="360" alt="Exploded view of the case with a XIAO RP2040">](https://jespino.github.io/the-tup/?board=xiao#build) | [<img src="docs/img/readme/case-zero.webp" width="360" alt="Exploded view of the case with an RP2040-Zero">](https://jespino.github.io/the-tup/?board=zero#build) |
| **Files** | [STL to print](docs/stl/the-tup-case-print.stl) · [source](case/the-tup-pio.tcad) | [STL to print](docs/stl/the-tup-case-zero-print.stl) · [source](case/the-tup-zero.tcad) |
| **Wires** | <img src="docs/img/readme/wiring-xiao.svg" width="360" alt="VBUS to 5V and GND to GND on one side of the board, D− to D5 and D+ to D4 on the other"> | <img src="docs/img/readme/wiring-zero.svg" width="360" alt="VBUS to 5V, D− to GP12, D+ to GP11, GND to GND"> |
| **D+ / D−** | D4 (GPIO6) / D5 (GPIO7) | GPIO11 / GPIO12 |
| **Firmware tested on** | An emulator | A real board |

Press a case to turn it in 3D on the website, where you can also find how to print and
assemble it. The buttons B and R are in opposite places in the two cases.

> [!IMPORTANT]
> Check the names printed on your USB-A module, because their order can change. A
> mistake with VBUS can damage the board.

### Print the case

The STL files have all the parts, already in position. Do not turn them.

| Setting | Use |
|---|---|
| **Supports** | None |
| **Layer height** | 0.2 mm, with a 0.4 mm nozzle |
| **Walls** | 3 or more, so that the screws hold well |
| **Infill** | 20% |
| **Material** | PLA or PETG |
| **Brim** | Only for the buttons, because they are small and can come off the bed |

**To change the design**, open the `case` folder in
[TCAD Studio](https://github.com/jespino/tcad-studio) and ask your coding agent, such as
Claude Code or Codex, for any change: "my USB-A module is 20 × 15 mm, change the case to
fit it". You see the result in 3D as it works. Then choose the view `print` and save the
STL.

### Install the firmware

Install [TinyGo](https://tinygo.org/getting-started/install/), connect the board and run:

```sh
git clone https://github.com/jespino/the-tup
cd the-tup
tinygo flash -target=xiao-rp2040 .            # or
tinygo flash -target=waveshare-rp2040-zero .
```

If TinyGo does not find the board, hold BOOT while you connect it and try again.
`tinygo monitor -target=xiao-rp2040` shows messages about the keyboard.

<details>
<summary><b>Other pins, other boards and other sizes</b></summary>

- To use other pins or another RP2040 board, see the `board_*.go` files.
- With short wires you need no other parts. For a permanent board, see the
  [guide of the USB driver](https://jespino.github.io/tinygo-pio-usb/guide.html#wiring).
- The cases are for a USB-A module of 17.5 × 16.5 mm. For another one, use TCAD Studio as
  above, or change the parameters at the top of the source and generate the files again
  with its `tcad` command:

```sh
for v in exploded print; do
  tcad build -D view=$v -o docs/stl/the-tup-case-$v.stl case/the-tup-pio.tcad
  tcad build -D view=$v -o docs/stl/the-tup-case-zero-$v.stl case/the-tup-zero.tcad
done
```

</details>

## Limits

- The keyboard must be connected directly and support the boot protocol, as most
  do. Keyboards with a USB hub inside do not work.
- Media keys and other special keys are not passed, and up to 6 keys can be held
  at the same time, plus modifiers.
- It does not wake up a suspended computer, and it may not work in the BIOS.
- A macro can have about 2000 key presses, and all of them share 16 KB: about
  8000 key presses.

## Code

It is written in Go with [TinyGo](https://tinygo.org/).

- `macro/` has the logic (`engine.go`) and the storage (`store.go`), without
  hardware.
- The other files connect it to the hardware. The keyboard uses
  [tinygo-pio-usb](https://github.com/jespino/tinygo-pio-usb), and the computer
  uses the native USB port.

```sh
go test ./...                           # logic and storage
cd emulator && npm install && npm test  # the compiled firmware
```

The second test runs the firmware in
[rp2040js](https://github.com/wokwi/rp2040js) with a simulated keyboard,
computer, button, LED and flash memory. It includes restarts, a computer that
sleeps and a keyboard that is unplugged or changed for another one.

## License

[MIT](LICENSE)
