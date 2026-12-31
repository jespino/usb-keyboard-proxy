# usb-keyboard-proxy

**Record a macro on any key of your USB keyboard, with a small box that you can build yourself.**

[![A laptop and a keyboard, connected through a very small box](docs/img/hero.webp)](https://jespino.github.io/usb-keyboard-proxy/)

Connect it between a keyboard and a computer. Keys pass through as always, until
you record a macro on one of them. There is nothing to install on the computer.

**[Website](https://jespino.github.io/usb-keyboard-proxy/)** · **[Record a macro](#record-a-macro)** · **[Build your own](#build-your-own)** · **[Limits](#limits)**

## Record a macro

<table>
<tr>
<th width="25%">1. Press button B</th>
<th width="25%">2. Choose a key</th>
<th width="25%">3. Type the macro</th>
<th width="25%">4. Press B again</th>
</tr>
<tr>
<td align="center" valign="top"><img src="docs/img/readme/step-1.svg" width="200" alt="Box with button B pressed and a red light"><br>The light turns red</td>
<td align="center" valign="top"><img src="docs/img/readme/step-2.svg" width="200" alt="Box with a blinking red light"><br>The light blinks. The computer does not receive this key</td>
<td align="center" valign="top"><img src="docs/img/readme/step-3.svg" width="200" alt="Box with a blinking red light"><br>The computer receives these keys, so you see what you do</td>
<td align="center" valign="top"><img src="docs/img/readme/step-4.svg" width="200" alt="Box with button B pressed and a green light"><br>The light turns green for a moment: the macro is saved</td>
</tr>
</table>

B is the BOOT button of the board. From now on, the key that you chose types the macro.

| To do this | Do this |
|---|---|
| Replace a macro | Record another one on the same key |
| Remove a macro | Press B, press the key, and press B again without typing anything |
| Cancel | Press B twice, without choosing a key |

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
number pad to the box. Its number pad sends the same keys as the small keypad. For GIMP,
for example:

1. Press button B.
2. Press <kbd>4</kbd> on the number pad, the key with the GIMP sticker.
3. Open the launcher of your system (see the table) and wait until you see it.
4. Type `gimp` and press <kbd>Enter</kbd>.
5. Press button B again. Do the same for each application.

**Then, connect the keypad** to the box instead of the keyboard. The macros are saved in
the box, so its keys already work.

| System | Launcher | A faster way, without the launcher |
|---|---|---|
| **Windows** | <kbd>Win</kbd> | Pin the application to the taskbar, and record <kbd>Win</kbd> <kbd>1</kbd> for the first one, <kbd>Win</kbd> <kbd>2</kbd> for the second one, and so on. |
| **macOS** | <kbd>Cmd</kbd> <kbd>Space</kbd> | Make a shortcut that opens the application in the Shortcuts app, give it a key combination, and record that combination. |
| **Linux: GNOME** | <kbd>Super</kbd> | Pin the application to the dash, and record <kbd>Super</kbd> <kbd>1</kbd> for the first one, <kbd>Super</kbd> <kbd>2</kbd> for the second one, and so on. |
| **Linux: KDE Plasma** | <kbd>Meta</kbd> | Pin the application to the task manager, and record <kbd>Meta</kbd> <kbd>1</kbd> for the first one, <kbd>Meta</kbd> <kbd>2</kbd> for the second one, and so on. |
| **Linux: i3 or Sway** | <kbd>Mod</kbd> <kbd>D</kbd> | Add a line to your configuration, such as `bindsym $mod+F1 exec gimp`, and record <kbd>Mod</kbd> <kbd>F1</kbd>. |

Cmd, Super, Meta and usually Mod are the Windows key of a PC keyboard.

## Build your own

You need one of these boards, a USB-A socket on a small board with 4 pins, four short
wires and a printed case.

| | [Seeed Studio XIAO RP2040](https://wiki.seeedstudio.com/XIAO-RP2040/) | [Waveshare RP2040-Zero](https://www.waveshare.com/wiki/RP2040-Zero) |
|---|:---:|:---:|
| **Case** | [<img src="docs/img/readme/case-xiao.webp" width="360" alt="Exploded view of the case with a XIAO RP2040">](https://jespino.github.io/usb-keyboard-proxy/?board=xiao#build) | [<img src="docs/img/readme/case-zero.webp" width="360" alt="Exploded view of the case with an RP2040-Zero">](https://jespino.github.io/usb-keyboard-proxy/?board=zero#build) |
| **Files** | [STL to print](docs/stl/usb-keyboard-proxy-case-print.stl) · [source](case/usbproxy-pio.tcad) | [STL to print](docs/stl/usb-keyboard-proxy-case-zero-print.stl) · [source](case/usbproxy-zero.tcad) |
| **Wires** | <img src="docs/img/readme/wiring-xiao.svg" width="360" alt="VBUS to 5V, D− to D9, D+ to D10, GND to GND"> | <img src="docs/img/readme/wiring-zero.svg" width="360" alt="VBUS to 5V, D− to GP13, D+ to GP12, GND to GND"> |
| **D+ / D−** | D10 (GPIO3) / D9 (GPIO4) | GPIO12 / GPIO13 |
| **Firmware tested on** | An emulator | A real board |

Press a case to turn it in 3D on the website, where you can also find how to print and
assemble it. The buttons B and R are in opposite places in the two cases.

> [!IMPORTANT]
> Check the names printed on your USB-A module, because their order can change. A
> mistake with VBUS can damage the board.

In the RP2040-Zero case, the board rests on a support under GP13 (D−): solder that
wire from the top and leave the pad flat underneath.

### Install the firmware

Install [TinyGo](https://tinygo.org/getting-started/install/), connect the board and run:

```sh
git clone https://github.com/jespino/usb-keyboard-proxy
cd usb-keyboard-proxy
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
- The cases are for a USB-A module of 17.5 × 16.5 mm. For another one, change the
  parameters at the top of the source and generate the files again:

```sh
for v in exploded print; do
  tcad build -D view=$v -o docs/stl/usb-keyboard-proxy-case-$v.stl case/usbproxy-pio.tcad
  tcad build -D view=$v -o docs/stl/usb-keyboard-proxy-case-zero-$v.stl case/usbproxy-zero.tcad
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
