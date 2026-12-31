# usb-keyboard-proxy

A USB keyboard proxy with macros for the
[Seeed Studio XIAO RP2040](https://wiki.seeedstudio.com/XIAO-RP2040/), written
in Go with [TinyGo](https://tinygo.org/). Connect it between a keyboard and a
computer: keys pass through, and you can record a macro on any of them with the
button of the board. No software is needed on the computer.

**Status: tested in an emulator, not on a real board yet.**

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
- A macro is typed as fast as the computer reads it, without the pauses that you
  made. It runs once, even if you hold the key.
- Macros are stored in the flash memory. They survive power cuts and firmware
  updates.
- **Macros are not encrypted.** Do not record passwords: anyone with the board
  can type or read them.

## Wiring

Connect a USB-A socket to the XIAO. The four pins are on the same side:

| USB-A | XIAO RP2040 |
|---|---|
| VBUS | 5V |
| GND | GND |
| D+ | D10 (GPIO3) |
| D− | D9 (GPIO4) |

With short wires you need no other parts. For a permanent board, see the
[guide of the USB driver](https://jespino.github.io/tinygo-pio-usb/guide.html#wiring).
To use other pins or another RP2040 board, see `board_xiao_rp2040.go`.

## Install

```sh
git clone https://github.com/jespino/usb-keyboard-proxy
cd usb-keyboard-proxy
tinygo flash -target=xiao-rp2040 .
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
