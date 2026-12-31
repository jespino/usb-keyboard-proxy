// Package macro has the logic of the keyboard proxy, without any hardware: it
// receives the reports of the keyboard and decides the reports for the computer.
package macro

// Report is a boot keyboard report: modifiers, a reserved byte and up to 6 keys.
type Report [8]byte

const (
	errorRollOver = 0x01 // usage that fills the report if too many keys are held
	firstModifier = 0xe0 // usage of Left Ctrl, which is bit 0 of the modifiers
)

const (
	// maxKeys is the maximum length of a macro: a press and a release count as 2.
	maxKeys = 4096
	// maxQueue is the number of pending items over which the keyboard waits.
	maxQueue = 32
)

// Macro is a key and what it types.
type Macro struct {
	Modifiers uint8 // that must be held with the key
	Key       uint8
	// Keys has the usages of the keys that change, in order. Each one is a
	// press if the key was released, and a release if it was pressed.
	Keys []byte
}

// Mode is what the proxy does with the keys.
type Mode uint8

const (
	Running   Mode = iota // passes keys and runs macros
	Choosing              // the next key is the one that will run the new macro
	Recording             // passes keys and records them
)

type heldKey struct {
	key   uint8
	muted bool // the computer does not see it
}

// item is a pending report or, if it has keys, a macro that starts from it.
type item struct {
	report Report
	keys   []byte
}

// Engine is the state of the proxy. The zero value has no macros.
type Engine struct {
	macros []Macro
	mode   Mode

	// State of the keyboard.
	modifiers uint8
	held      [6]heldKey

	// Macro being recorded, and the keys pressed since it started.
	recording Macro
	pressed   []byte
	overflow  bool

	// Output.
	queue   []item
	playing []byte // rest of the macro
	base    Report // keys held on the keyboard during the macro
	played  Report // keys held by the macro
	last    Report
}

// Mode returns the current mode.
func (e *Engine) Mode() Mode { return e.mode }

// SetMacros replaces all the macros.
func (e *Engine) SetMacros(m []Macro) { e.macros = m }

// Click processes a click of the button. If it ends a recording, it returns the
// new list of macros, which is not used until SetMacros is called. An empty
// recording removes the macro of the key.
func (e *Engine) Click() (macros []Macro, changed bool, err error) {
	switch e.mode {
	case Running:
		e.mode = Choosing
		return nil, false, nil
	case Choosing:
		e.mode = Running
		return nil, false, nil
	}
	e.mode = Running
	if e.overflow {
		return nil, false, ErrFull
	}
	m := e.recording
	m.Keys = append(m.Keys, e.pressed...) // release what is still pressed
	for _, old := range e.macros {
		if old.Modifiers != m.Modifiers || old.Key != m.Key {
			macros = append(macros, old)
		}
	}
	if len(m.Keys) > 0 {
		macros = append(macros, m)
	}
	return macros, true, nil
}

// Ready reports whether there is room for another report of the keyboard. If
// not, the keyboard has to wait: it keeps its own changes for some time.
func (e *Engine) Ready() bool { return len(e.queue) < maxQueue }

// Update processes a report of the keyboard.
func (e *Engine) Update(in Report) {
	if in[2] == errorRollOver {
		return // the keyboard does not know which keys are held
	}
	for i, h := range e.held {
		if h.key != 0 && !contains(in[2:], h.key) {
			e.held[i] = heldKey{}
			e.record(h.key, false)
		}
	}
	for i := uint8(0); i < 8; i++ {
		if bit := uint8(1) << i; (e.modifiers^in[0])&bit != 0 {
			e.record(firstModifier+i, in[0]&bit != 0)
		}
	}
	e.modifiers = in[0]
	for _, k := range in[2:] {
		if k != 0 && !e.isHeld(k) {
			e.press(k)
		}
	}
	e.pass()
}

// Release processes the disconnection of the keyboard.
func (e *Engine) Release() { e.Update(Report{}) }

func (e *Engine) press(k uint8) {
	switch e.mode {
	case Choosing:
		e.recording = Macro{Modifiers: e.modifiers, Key: k}
		e.pressed = e.pressed[:0]
		e.overflow = false
		e.mode = Recording
		e.hold(k, true)
		return
	case Running:
		for _, m := range e.macros {
			if m.Key == k && m.Modifiers == e.modifiers {
				e.hold(k, true)
				e.run(m)
				return
			}
		}
	}
	e.record(k, true)
	e.hold(k, false)
	e.pass() // one report for each key, to keep their order
}

func (e *Engine) run(m Macro) {
	// If a key of the macro is already held, it has to be released first.
	for i := range e.held {
		if contains(m.Keys, e.held[i].key) {
			e.held[i].muted = true
		}
	}
	// The macro runs without the modifiers that are held now, and the report
	// that comes after it restores them.
	base := e.current()
	base[0] = 0
	e.queue = append(e.queue, item{base, m.Keys})
}

// record adds a change to the recording. Keys pressed before it started are
// not a part of it.
func (e *Engine) record(k uint8, press bool) {
	if e.mode != Recording {
		return
	}
	if press {
		if len(e.recording.Keys)+len(e.pressed)+2 > maxKeys {
			e.overflow = true
			return
		}
		e.pressed = append(e.pressed, k)
	} else {
		i := 0
		for i < len(e.pressed) && e.pressed[i] != k {
			i++
		}
		if i == len(e.pressed) {
			return
		}
		e.pressed = append(e.pressed[:i], e.pressed[i+1:]...)
	}
	e.recording.Keys = append(e.recording.Keys, k)
}

func (e *Engine) hold(k uint8, muted bool) {
	for i := range e.held {
		if e.held[i].key == 0 {
			e.held[i] = heldKey{k, muted}
			return
		}
	}
}

func (e *Engine) isHeld(k uint8) bool {
	for _, h := range e.held {
		if h.key == k {
			return true
		}
	}
	return false
}

// current returns the report for the keys held now.
func (e *Engine) current() (r Report) {
	r[0] = e.modifiers
	for _, h := range e.held {
		if h.key != 0 && !h.muted {
			add(&r, h.key)
		}
	}
	return r
}

func (e *Engine) pass() { e.queue = append(e.queue, item{report: e.current()}) }

// Next returns the next report for the computer, if there is any.
func (e *Engine) Next() (Report, bool) {
	for {
		var r Report
		if len(e.playing) > 0 {
			toggle(&e.played, e.playing[0])
			e.playing = e.playing[1:]
			r = e.played
			for _, k := range e.base[2:] {
				add(&r, k)
			}
		} else if len(e.queue) > 0 {
			it := e.queue[0]
			n := copy(e.queue, e.queue[1:])
			e.queue[n] = item{}
			e.queue = e.queue[:n]
			e.playing, e.base, e.played = it.keys, it.report, Report{}
			r = it.report
		} else {
			return Report{}, false
		}
		if r != e.last {
			e.last = r
			return r, true
		}
	}
}

// Drop discards everything that is pending except the current state of the
// keyboard. Use it if the computer does not read the reports.
func (e *Engine) Drop() {
	e.queue = e.queue[:0]
	e.playing = nil
	e.pass()
}

func toggle(r *Report, k uint8) {
	if k >= firstModifier {
		r[0] ^= 1 << (k & 7)
		return
	}
	for i := 2; i < len(r); i++ {
		if r[i] == k {
			r[i] = 0
			return
		}
	}
	add(r, k)
}

// add adds a key if there is room.
func add(r *Report, k uint8) {
	for i := 2; i < len(r) && k != 0; i++ {
		if r[i] == 0 {
			r[i] = k
			return
		}
	}
}

func contains(keys []byte, k uint8) bool {
	for _, v := range keys {
		if v == k {
			return true
		}
	}
	return false
}
