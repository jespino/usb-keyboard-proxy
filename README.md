# usb-keyboard-proxy

![A keyboard connected to a small box, which is connected to a laptop](docs/img/hero.webp)

**[How to use it and build your own](https://jespino.github.io/usb-keyboard-proxy/)**

A USB keyboard proxy with macros for the
[Seeed Studio XIAO RP2040](https://wiki.seeedstudio.com/XIAO-RP2040/) and the
Waveshare RP2040-Zero, written in Go with [TinyGo](https://tinygo.org/). Connect it between a keyboard and a
computer: keys pass through, and you can record a macro on any of them with the
button of the board. No software is needed on the computer.

**Status:** works on a real RP2040-Zero. The XIAO RP2040 version has the same code
with other pins, and so far it has only been tested in an emulator.

## Record a macro

1. Click the **BOOT** button (B). The RGB LED turns red.
2. Press the key that will run the macro. The computer does not receive it, and
   the LED starts to blink in red.
3. Type the macro, with any key combinations. The computer receives these keys,
   so you can see what you do.
4. Click the button again. The LED turns green for a moment: the macro is saved.

From now on, that key types the macro.

| To do this | Do this |
|---|---|
| Replace a macro | Record another one on the same key |
| Remove a macro | Click, press the key, and click again without typing anything |
| Cancel | Click again before choosing a key |

A yellow LED means that the macro was not saved, usually because it is too long.

Details:

- The key can have modifiers: a macro on Ctrl+F1 does not change F1. Left and
  right modifiers are different. A modifier alone cannot run a macro.
- Macros do not run other macros, nor while you are recording.
- A macro is typed as fast as the computer reads it, but pauses of more than
  0.2 seconds are kept, up to 5 seconds. If a combination opens something, such
  as a launcher, wait until you see it before you type.
- A macro runs once, even if you hold the key.
- Macros are stored in the flash memory. They survive power cuts and firmware
  updates.
- **Macros are not encrypted.** Do not record passwords: anyone with the board
  can type or read them.

## Wiring

Connect a USB-A socket to the board:

| USB-A | XIAO RP2040 | RP2040-Zero |
|---|---|---|
| VBUS | 5V | 5V |
| GND | GND | GND |
| D+ | D10 (GPIO3) | GPIO12 |
| D− | D9 (GPIO4) | GPIO13 |

With short wires you need no other parts. For a permanent board, see the
[guide of the USB driver](https://jespino.github.io/tinygo-pio-usb/guide.html#wiring).
To use other pins or another RP2040 board, see the `board_*.go` files.

## Case

There is a 3D-printed case for each board, with a USB-A module of 17.5 × 16.5 mm.
You can [see them in 3D](https://jespino.github.io/usb-keyboard-proxy/#build).

| Board | Source | To print |
| --- | --- | --- |
| XIAO RP2040 | `case/usbproxy-pio.tcad` | [STL](docs/stl/usb-keyboard-proxy-case-print.stl) |
| RP2040-Zero | `case/usbproxy-zero.tcad` | [STL](docs/stl/usb-keyboard-proxy-case-zero-print.stl) |

In the RP2040-Zero case, the board rests on a support under GP13 (D−): solder that
wire from the top and leave the pad flat underneath.

After changing a case, generate its files again:

```sh
for v in exploded print; do
  tcad build -D view=$v -o docs/stl/usb-keyboard-proxy-case-$v.stl case/usbproxy-pio.tcad
  tcad build -D view=$v -o docs/stl/usb-keyboard-proxy-case-zero-$v.stl case/usbproxy-zero.tcad
done
```

## Install

```sh
git clone https://github.com/jespino/usb-keyboard-proxy
cd usb-keyboard-proxy
tinygo flash -target=xiao-rp2040 .            # or
tinygo flash -target=waveshare-rp2040-zero .
```

If TinyGo does not find the board, hold BOOT while you connect it and try again.
`tinygo monitor -target=xiao-rp2040` shows messages about the keyboard.

## Limits

- The keyboard must be connected directly and support the boot protocol, as most
  do. Keyboards with a USB hub inside do not work.
- Media keys and other special keys are not passed, and up to 6 keys can be held
  at the same time, plus modifiers.
- It does not wake up a suspended computer, and it may not work in the BIOS.
- A macro can have about 2000 key presses, and all of them share 16 KB: about
  8000 key presses.

## Code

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
sleeps and an unplugged keyboard.
