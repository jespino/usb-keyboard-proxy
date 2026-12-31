// Runs the firmware in an emulated board (BOARD=xiao-rp2040 by default), with a simulated keyboard,
// computer, BOOT button, RGB LED and flash memory.
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The emulator of the USB driver is in its module.
const here = dirname(fileURLToPath(import.meta.url));
const module = execFileSync('go', ['list', '-m', '-f', '{{.Dir}}', 'github.com/jespino/tinygo-pio-usb'], { cwd: here }).toString().trim();
mkdirSync(join(here, 'driver'), { recursive: true });
for (const f of ['simulate.js', 'usbdevice.js', 'pio.js']) {
  copyFileSync(join(module, 'emulator', f), join(here, 'driver', f));
  chmodSync(join(here, 'driver', f), 0o644);
}
const { build, CLOCK, simulate } = await import('./driver/simulate.js');
const { USBDevice } = await import('./driver/usbdevice.js');

const TARGET = process.env.BOARD ?? 'xiao-rp2040';
const hardware = { 'xiao-rp2040': { pin: 3 }, 'waveshare-rp2040-zero': { pin: 12, rgb: true } }[TARGET];
const CTRL = 1, SHIFT = 2, F1 = 0x3a, F2 = 0x3b, F3 = 0x3c;
const FLASH_SIZE = 2 << 20, DATA = FLASH_SIZE - (32 << 10);

class Keyboard extends USBDevice {
  constructor(options) {
    super({ lowSpeed: true, clock: CLOCK, ...options });
    this.maxPacket = 8;
    this.leds = null;
  }
  makeDescriptors() {
    return {
      1: [18, 1, 0x10, 1, 0, 0, 0, 8, 0x34, 0x12, 0x78, 0x56, 0, 1, 0, 0, 0, 1],
      2: [9, 2, 34, 0, 1, 1, 0, 0xa0, 50, 9, 4, 0, 0, 1, 3, 1, 1, 0,
        9, 0x21, 0x11, 1, 0, 1, 0x22, 63, 0, 7, 5, 0x81, 3, 8, 0, 10],
    };
  }
  classRequest(s, control) {
    if (s[0] !== 0x21) return false;
    if (s[1] === 9) control.onData = (d) => { this.leds = d[0]; };
    return true;
  }
  report(mods, ...keys) { this.loop.push(mods, 0, ...keys, ...Array(6 - keys.length).fill(0)); }
  tap(mods, ...keys) {
    for (const k of keys) {
      if (mods) this.report(mods);
      this.report(mods, k);
      if (mods) this.report(mods);
      this.report(0);
    }
  }
}

class Computer {
  constructor(mcu) {
    const usb = mcu.usbCtrl;
    this.clock = mcu.clock;
    this.times = []; // of each report, in ms
    this.text = '';
    this.last = [0, 0, 0, 0, 0, 0, 0, 0];
    this.configured = false;
    let stage = 0;

    // While the computer sleeps, it does not read the keyboard. Like a real
    // host, it ignores a packet with the same DATA0/DATA1 as the previous one.
    this.asleep = false;
    let toggle = null, unread = null;
    const HID_IN = 3;
    const ready = usb.indicateBufferReady;
    const pid = () => mcu.usbDPRAMView.getUint32(0x80 + HID_IN * 8, true) >> 13 & 1;
    usb.indicateBufferReady = (ep, out) => {
      if (ep !== HID_IN || out) return ready.call(usb, ep, out);
      this.repeated = pid() === toggle;
      if (this.asleep) return;
      toggle = pid();
      ready.call(usb, ep, out);
    };
    this.wake = () => {
      this.asleep = false;
      if (!unread) return;
      const data = unread;
      unread = null;
      const repeated = pid() === toggle;
      toggle = pid();
      if (!repeated) this.receive(data);
      ready.call(usb, HID_IN, false);
    };
    usb.onUSBEnabled = () => usb.resetDevice();
    usb.onResetReceived = () => usb.sendSetupPacket(new Uint8Array([0, 5, 1, 0, 0, 0, 0, 0]));
    usb.onEndpointWrite = (ep, data) => {
      usb.sieStatus |= 1 << 30; // ACK_REC
      if (ep === 0 && data.length === 0) {
        if (++stage === 1) usb.sendSetupPacket(new Uint8Array([0, 9, 1, 0, 0, 0, 0, 0]));
        else this.configured = true;
      } else if (data.length === 9 && data[0] === 2) {
        if (this.asleep) unread = [...data.slice(1)];
        else if (!this.repeated) this.receive([...data.slice(1)]);
      }
    };
  }
  receive(r) {
    this.times.push(this.clock.nanos / 1e6);
    for (const k of r.slice(2)) {
      if (!k || this.last.slice(2).includes(k)) continue;
      const c = k === F1 ? 'F1' : k === F2 ? 'F2' : String.fromCharCode(93 + k);
      this.text += (r[0] & CTRL ? '^' : '') + (r[0] & SHIFT ? c.toUpperCase() : c);
    }
    this.last = r;
  }
}

// Board emulates what is around the RP2040.
class Board {
  constructor(mcu, data) {
    this.colors = [];
    this.errors = [];
    this.erased = 0;
    if (data) mcu.flash.set(data, DATA);
    this.data = () => mcu.flash.slice(DATA, FLASH_SIZE);
    const error = (m) => { if (this.errors.length < 5) this.errors.push(m); };

    // BOOT button: it is only visible while the chip select is an input, and
    // then the flash cannot be used.
    this.button = false;
    let ctrl = 0;
    const floating = () => (ctrl >> 12 & 3) === 2;
    const cs = mcu.qspi[1];
    cs.padValue = 0x5a; // reset value of the chip: input enabled, with pull-up
    const update = () => cs.setInputValue(!(floating() && this.button));
    update();
    const io = mcu.peripherals[0x40018];
    io.readUint32 = (o) => (o === 0xc ? ctrl : 0);
    io.writeUint32 = (o, v) => { if (o === 0xc) { ctrl = v; update(); } };
    let busy = false;
    for (const m of ['readUint32', 'readUint16', 'readUint8']) {
      const read = mcu[m];
      mcu[m] = function (a) {
        if ((a >>> 24) === 0x10 && (floating() || busy)) error(`flash read at ${(a >>> 0).toString(16)} while it is not available`);
        return read.call(this, a);
      };
    }

    // The LED is the only user of PIO1.
    const led = {
      machines: [], pinValues: 0, pinDirections: 0,
      readUint32: (o) => (o === 4 ? 0x0f000f00 : 0), // FSTAT: FIFOs empty
      writeUint32Atomic: (o, v) => {
        if (o !== 0x10) return;
        let [g, r, b] = [v >>> 24, v >>> 16 & 255, v >>> 8 & 255];
        if (hardware.rgb) [r, g] = [g, r];
        this.colors.push(r && g ? 'yellow' : r ? 'red' : g ? 'green' : b ? 'blue' : 'off');
      },
    };
    mcu.pio[1] = mcu.peripherals[0x50300] = led;

    // Functions of the boot ROM. Each one is a breakpoint, a delay loop with
    // the count in r0, and a return.
    const names = ['IF', 'EX', 'RE', 'RP', 'FC'];
    const rom = new Uint16Array(mcu.bootrom.buffer);
    rom[0x14 / 2] = 0x40;
    rom[0x18 / 2] = 0x101;
    rom.set([0xbe00, 0x4770], 0x80); // lookup: bkpt 0; bx lr
    names.forEach((_, i) => rom.set([0xbe01 + i, 0x3801, 0xd1fd, 0x4770], 0x90 + i * 8)); // bkpt; subs; bne; bx lr
    mcu.onBreak = (code) => {
      const r = mcu.core.registers;
      if (code === 0) {
        const i = names.indexOf(String.fromCharCode(r[1] & 255, r[1] >> 8));
        if (i < 0) error('unknown ROM function');
        r[0] = 0x121 + i * 16;
        return;
      }
      const name = names[code - 1], [offset, count] = [r[0], r[name === 'RP' ? 2 : 1]];
      r[0] = 1;
      if (name === 'EX') busy = true;
      if (name === 'FC') busy = false;
      if (name === 'RE' || name === 'RP') {
        if (!busy) error(`${name} without leaving XIP`);
        if (offset < DATA || offset + count > FLASH_SIZE) error(`${name} at ${offset.toString(16)}: outside of the data`);
      }
      if (name === 'RE') {
        if (offset % 4096 || count % 4096) error('erase not aligned');
        mcu.flash.fill(0xff, offset, offset + count);
        this.erased += count / 4096;
        r[0] = 45e-3 * CLOCK / 3; // the time of a real erase
      } else if (name === 'RP') {
        const src = r[1] - 0x20000000;
        for (let i = 0; i < count; i++) mcu.flash[offset + i] &= mcu.sram[src + i];
        r[0] = 400e-6 * CLOCK / 3;
      }
    };
  }
}

const elf = build(TARGET, 'usb', '..');

// run executes a script, which yields conditions to wait for.
function run(name, script, { data, ...options } = {}) {
  const kb = new Keyboard(options);
  let pc, board, ms = 0;
  const { errors } = simulate(elf, kb, {
    pin: hardware.pin,
    limit: 8,
    done: () => false,
    setup: (mcu, finish) => {
      pc = new Computer(mcu);
      board = new Board(mcu, data);
      const steps = script({ kb, pc, board, errors: board.errors });
      let until = () => kb.leds !== null && pc.configured;
      return () => {
        ms++;
        while (until()) {
          const { done, value } = steps.next();
          if (done) return finish();
          if (typeof value === 'number') { const end = ms + value; until = () => ms >= end; } else until = value;
        }
      };
    },
  });
  errors.push(...board.errors);
  // Frames stop while the flash is erased.
  const real = errors.filter((e) => !/frame/i.test(e) || !board.erased);
  console.log(`${real.length ? 'FAIL' : 'ok  '} ${name}`);
  if (real.length) { console.log(real.slice(0, 12).join('\n'), '\ntext:', pc.text, 'LED:', board.colors.join(' ')); process.exitCode = 1; }
  return board.data();
}

const KEYPAD7 = 0x5f;
const keys = (s) => [...s].map((c) => c.charCodeAt(0) - 93);
function* click(board) { board.button = true; yield 60; board.button = false; yield 60; }
function* typed({ kb, pc, errors }, want) {
  yield () => !kb.loop.length;
  yield 40;
  if (pc.text !== want) errors.push(`typed "${pc.text}", want "${want}"`);
  if (pc.last.some((b) => b)) errors.push(`keys left pressed: ${pc.last}`);
  pc.text = '';
}
function led(board, errors, want) {
  if (!want.test(board.colors.join(' '))) errors.push(`LED: ${board.colors.join(' ')}, want ${want}`);
  board.colors.length = 0;
}

for (const lowSpeed of [true, false]) {
  const speed = lowSpeed ? 'low speed' : 'full speed';
  const data = run(`record and run, ${speed}`, function* (t) {
    const { kb, pc, board, errors } = t;
    kb.tap(0, ...keys('abc'), F1);
    yield* typed(t, 'abcF1');
    board.colors.length = 0;

    yield* click(board);
    led(board, errors, /^red$/);
    kb.tap(0, F1);
    yield* typed(t, '');
    kb.tap(0, ...keys('hi'));
    kb.tap(CTRL, ...keys('v'));
    kb.tap(SHIFT, ...keys('x'));
    yield* typed(t, 'hi^vX');
    yield 600;
    led(board, errors, /^(off|red)( (off|red))+$/);
    yield* click(board);
    yield 700;
    led(board, errors, /^(red )?(off )?green off$/);

    kb.tap(0, F1, ...keys('z'), F1);
    yield* typed(t, 'hi^vXzhi^vX');
    kb.tap(CTRL, F1); // another combination
    yield* typed(t, '^F1');

    yield* click(board);
    kb.tap(0, F2);
    kb.tap(0, ...keys('two'));
    yield* typed(t, 'two');
    yield* click(board);
    kb.tap(0, F2, F1);
    yield* typed(t, 'twohi^vX');

    // Pauses are kept, for example to wait for a launcher to open.
    yield* click(board);
    kb.tap(0, F3);
    kb.tap(0, ...keys('d'));
    yield 500;
    kb.tap(0, ...keys('e'));
    yield* typed(t, 'de');
    yield* click(board);
    pc.times = [];
    kb.tap(0, F3);
    yield 700;
    yield* typed(t, 'de');
    const gap = pc.times[2] - pc.times[1];
    if (pc.times.length !== 4 || gap < 440 || gap > 520) errors.push(`pause: reports at ${pc.times}`);
  }, { lowSpeed });

  if (!lowSpeed) continue;
  const removed = run('after a restart', function* (t) {
    const { kb, pc, board } = t;
    kb.tap(0, F1, F2);
    yield* typed(t, 'hi^vXtwo');
    // An empty recording removes the macro.
    yield* click(board);
    kb.tap(0, F1);
    yield* typed(t, '');
    yield* click(board);
    yield 100;
    kb.tap(0, F1, F2);
    yield* typed(t, 'F1two');
    // Two clicks do nothing.
    yield* click(board);
    yield* click(board);
    kb.tap(0, F2);
    yield* typed(t, 'two');
    // The computer sleeps for some time: old keys are lost, but the next ones
    // work and no key stays pressed.
    pc.asleep = true;
    kb.tap(0, ...keys('abcdef'));
    yield () => !kb.loop.length;
    yield 700;
    kb.tap(0, ...keys('gh'));
    yield () => !kb.loop.length;
    yield 100;
    pc.wake();
    yield 50;
    pc.text = '';
    kb.report(0, 4);
    yield () => !kb.loop.length;
    yield 600; // held
    kb.report(0);
    kb.tap(0, ...keys('bc'));
    yield* typed(t, 'abc');
    // It wakes up when a key is already held.
    pc.asleep = true;
    kb.tap(0, ...keys('a'));
    kb.report(0, 0x1d); // z
    yield 700;
    pc.wake();
    yield 50;
    kb.report(0);
    yield* typed(t, 'z');
    // Unplug with a key held.
    kb.report(0, 4);
    yield () => !kb.loop.length;
    yield 20;
    kb.attached = false;
    yield 200;
    yield* typed(t, 'a');
    // Change the keyboard in the middle of a recording, as with a keypad.
    const swap = function* () { kb.attached = false; yield 300; kb.attached = true; yield 1000; };
    yield* swap();
    yield* click(board);
    kb.tap(0, KEYPAD7);
    yield* typed(t, '');
    yield* swap();
    kb.tap(0, ...keys('gimp'));
    yield* typed(t, 'gimp');
    yield* click(board);
    yield* swap();
    kb.tap(0, KEYPAD7);
    yield* typed(t, 'gimp');
  }, { data });
  run('after removing a macro', function* (t) {
    t.kb.tap(0, F1, F2, KEYPAD7);
    yield* typed(t, 'F1twogimp');
  }, { data: removed });
}
