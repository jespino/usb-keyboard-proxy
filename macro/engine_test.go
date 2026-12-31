package macro

import (
	"strings"
	"testing"
	"time"
)

const (
	ctrl  = 1 << 0
	shift = 1 << 1
	f1    = 0x3a
	f2    = 0x3b
)

func a(c byte) byte { return c - 'a' + 4 }

func keys(mods byte, k ...byte) (r Report) {
	r[0] = mods
	copy(r[2:], k)
	return r
}

// bench is a keyboard, the proxy and a computer.
type bench struct {
	t *testing.T
	Engine
	seen Report
	text string
	now  time.Time
}

// send sends reports of the keyboard, and the computer reads the results.
func (b *bench) send(in ...Report) {
	for _, r := range in {
		b.Update(r, b.now)
	}
	b.read()
}

func (b *bench) read() {
	for {
		r, ok := b.Next(b.now)
		if !ok {
			return
		}
		for _, k := range r[2:] {
			if k == 0 || contains(b.seen[2:], k) {
				continue
			}
			name := string(rune('a' + k - 4))
			if k == f1 {
				name = "F1"
			} else if k == f2 {
				name = "F2"
			}
			if r[0]&ctrl != 0 {
				name = "C-" + name
			}
			if r[0]&shift != 0 {
				name = strings.ToUpper(name)
			}
			b.text += name
		}
		b.seen = r
	}
}

func (b *bench) typed(want string) {
	b.t.Helper()
	b.read()
	if b.text != want {
		b.t.Errorf("typed %q, want %q", b.text, want)
	}
	b.text = ""
}

func (b *bench) click() {
	b.t.Helper()
	m, changed, err := b.Click()
	if err != nil {
		b.t.Fatal(err)
	}
	if changed {
		b.SetMacros(m)
	}
}

// tap presses and releases each letter.
func (b *bench) tap(s string) {
	for _, c := range []byte(s) {
		b.send(keys(0, a(c)), Report{})
	}
}

// record records a macro for a key.
func (b *bench) record(trigger Report, do func()) {
	b.t.Helper()
	b.click()
	b.send(trigger, Report{})
	b.typed("")
	do()
	b.click()
	b.text = ""
}

func TestPass(t *testing.T) {
	b := &bench{t: t}
	b.tap("abc")
	b.send(keys(shift), keys(shift, a('d')), Report{})
	b.typed("abcD")
	if b.seen != (Report{}) {
		t.Error("keys left pressed")
	}
}

func TestRecordAndRun(t *testing.T) {
	b := &bench{t: t}
	b.click()
	if b.Mode() != Choosing {
		t.Fatal("not choosing")
	}
	b.send(keys(0, f1))
	if b.Mode() != Recording {
		t.Fatal("not recording")
	}
	b.send(Report{})
	b.typed("") // the computer does not see the chosen key
	b.tap("hi")
	b.send(keys(ctrl), keys(ctrl, a('c')), keys(ctrl), keys(ctrl, a('v')), Report{})
	b.typed("hiC-cC-v") // but it sees the recorded ones
	b.click()

	b.send(keys(0, f1))
	b.typed("hiC-cC-v")
	b.send(keys(0, f1)) // held
	b.typed("")
	b.send(Report{}, keys(0, f1), Report{}, keys(0, f1), Report{})
	b.typed("hiC-cC-vhiC-cC-v")
	b.tap("x")
	b.typed("x")
	if b.seen != (Report{}) {
		t.Error("keys left pressed")
	}
}

func TestReplaceAndRemove(t *testing.T) {
	b := &bench{t: t}
	b.record(keys(0, f1), func() { b.tap("one") })
	b.record(keys(0, f2), func() { b.tap("two") })
	b.record(keys(0, f1), func() { b.tap("six") })
	b.send(keys(0, f1), Report{}, keys(0, f2), Report{})
	b.typed("sixtwo")
	b.record(keys(0, f1), func() {})
	b.send(keys(0, f1), Report{}, keys(0, f2), Report{})
	b.typed("F1two")
}

func TestCancel(t *testing.T) {
	b := &bench{t: t}
	b.click()
	b.click()
	b.tap("a")
	b.typed("a")
}

func TestNoRecursion(t *testing.T) {
	b := &bench{t: t}
	b.record(keys(0, a('a')), func() { b.tap("ab") })
	b.record(keys(0, a('b')), func() { b.tap("a") })
	b.tap("ab")
	b.typed("aba")
}

func TestModifiers(t *testing.T) {
	b := &bench{t: t}
	b.click()
	// Ctrl is released after the choice, so it is not a part of the macro.
	b.send(keys(ctrl), keys(ctrl, f1), keys(ctrl), Report{})
	b.tap("hi")
	b.click()
	b.typed("hi")

	b.send(keys(0, f1), Report{})
	b.typed("F1")
	b.send(keys(ctrl), keys(ctrl, f1))
	b.typed("hi") // without Ctrl
	b.send(keys(ctrl), keys(ctrl, a('c')), Report{})
	b.typed("C-c") // which is still held after the macro
}

func TestHeldKeys(t *testing.T) {
	b := &bench{t: t}
	b.record(keys(0, f1), func() { b.tap("ab") })
	b.send(keys(0, a('x')), keys(0, a('x'), f1), keys(0, a('x')), Report{})
	b.typed("xab") // x is not typed again
	b.send(keys(0, a('a')), keys(0, a('a'), f1), Report{})
	b.typed("aab") // a is released to type it again
	if b.seen != (Report{}) {
		t.Error("keys left pressed")
	}
}

func TestFinishWithKeysHeld(t *testing.T) {
	b := &bench{t: t}
	b.click()
	b.send(keys(0, f1), Report{}, keys(shift), keys(shift, a('a')))
	b.click()
	b.send(Report{})
	b.typed("A")
	b.send(keys(0, f1), Report{})
	b.typed("A")
	if b.seen != (Report{}) {
		t.Errorf("keys left pressed: % x", b.seen)
	}
}

func TestSimultaneousKeys(t *testing.T) {
	b := &bench{t: t}
	b.send(keys(shift, a('a'), a('b')), keys(0, 1, 1, 1, 1, 1, 1), Report{})
	b.typed("AB")
}

func TestTooLong(t *testing.T) {
	b := &bench{t: t}
	b.click()
	b.send(keys(0, f1), Report{})
	for i := 0; i < maxKeys/2+1; i++ {
		b.tap("a")
	}
	if _, changed, err := b.Click(); err != ErrFull || changed {
		t.Error("the macro should not fit:", changed, err)
	}
	if b.Mode() != Running {
		t.Error("still recording")
	}
}

func TestDrop(t *testing.T) {
	b := &bench{t: t}
	b.record(keys(0, f1), func() { b.tap("abc") })
	b.Update(keys(0, f1), b.now)
	b.Next(b.now)
	b.Next(b.now)
	b.Update(keys(0, f1, a('x')), b.now)
	b.Drop()
	if r, ok := b.Next(b.now); !ok || r != keys(0, a('x')) {
		t.Errorf("got % x", r)
	}
	b.Release(b.now)
	b.read()
	if b.seen != (Report{}) {
		t.Error("keys left pressed")
	}
}

func TestReady(t *testing.T) {
	var e Engine
	for i := 0; e.Ready(); i++ {
		if i > maxQueue {
			t.Fatal("no limit")
		}
		e.Update(keys(0, a('a')), time.Time{})
	}
	for ok := true; ok; _, ok = e.Next(time.Time{}) {
	}
	if !e.Ready() {
		t.Error("still full")
	}
}

func TestPauses(t *testing.T) {
	const ms = time.Millisecond
	b := &bench{t: t, now: time.Unix(1, 0)}
	wait := func(d time.Duration) { b.now = b.now.Add(d) }
	b.record(keys(0, f1), func() {
		wait(time.Second) // before the first key: not recorded
		b.tap("a")
		wait(150 * ms) // short: not recorded
		b.tap("b")
		wait(400 * ms)
		b.tap("c")
		wait(time.Hour)
		b.tap("d")
		wait(time.Second) // after the last key: not recorded
	})
	b.send(keys(0, f1), Report{})
	b.typed("ab")
	b.tap("x") // keys wait for the end of the macro
	wait(390 * ms)
	b.typed("")
	wait(10 * ms)
	b.typed("c")
	wait(maxPause - ms)
	b.typed("")
	wait(ms)
	b.typed("dx")
	if b.seen != (Report{}) {
		t.Error("keys left pressed")
	}
}

// The time of a pause must not be taken for a key.
func TestPauseIsNotKey(t *testing.T) {
	b := &bench{t: t, now: time.Unix(1, 0)}
	b.record(keys(0, f1), func() {
		b.tap("a")
		b.now = b.now.Add(time.Duration(a('x')) * pauseUnit)
		b.tap("b")
	})
	b.send(keys(0, a('x')), keys(0, a('x'), f1))
	if b.seen != keys(0, a('x')) {
		t.Errorf("x was released: % x", b.seen)
	}
}

// A numeric keypad cannot type letters: its macros are typed on another
// keyboard, which is connected in the middle of the recording.
func TestSwapKeyboards(t *testing.T) {
	const keypad7 = 0x5f
	b := &bench{t: t}
	b.click()
	b.send(keys(0, keypad7), keys(0))
	b.Release(b.now)
	b.now = b.now.Add(time.Minute)
	b.tap("gimp")
	b.typed("gimp")
	b.Release(b.now)
	b.click()
	b.send(keys(0, keypad7), keys(0))
	b.typed("gimp") // now, without waiting for a minute
}
