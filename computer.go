//go:build rp2040

package main

import (
	"machine"
	"machine/usb/hid"
	"runtime/volatile"
	"time"

	"github.com/jespino/usb-keyboard-proxy/macro"
)

const (
	keyboardReportID = 2 // in the HID descriptor of TinyGo
	readTimeout      = 500 * time.Millisecond
)

// computer is the native USB port, where the proxy is a keyboard. It does not
// use package machine/usb/hid/keyboard, to send reports as they are.
type computer struct {
	busy volatile.Register8 // a report is waiting for the computer to read it
	leds volatile.Register8

	sent   time.Time
	last   macro.Report
	repeat bool
}

var pc computer

func init() { hid.SetHandler(&pc) }

// TxHandler runs in an interrupt when the computer has read a report.
func (c *computer) TxHandler() bool {
	c.busy.Set(0)
	return false
}

// RxHandler runs in an interrupt when the computer changes the LEDs.
func (c *computer) RxHandler(b []byte) bool {
	if len(b) >= 2 && b[0] == keyboardReportID {
		c.leds.Set(b[1])
	}
	return true
}

// update sends the next report if the computer has read the previous one.
func (c *computer) update(e *macro.Engine, now time.Time) {
	if !machine.USBDev.InitEndpointComplete {
		e.Drop()
		return
	}
	if c.busy.Get() != 0 {
		if now.Sub(c.sent) < readTimeout {
			return
		}
		// The computer is suspended or has restarted. Keep only the current
		// state, and replace the report that it has not read.
		e.Drop()
		if r, ok := e.Next(now); ok {
			c.send(r, now)
			// The computer may take the new report for a repetition of the
			// old one and ignore it.
			c.repeat = true
		}
		return
	}
	if c.repeat {
		c.repeat = false
		c.send(c.last, now)
		return
	}
	if r, ok := e.Next(now); ok {
		c.send(r, now)
	}
}

func (c *computer) send(r macro.Report, now time.Time) {
	var b [1 + len(r)]byte
	b[0] = keyboardReportID
	copy(b[1:], r[:])
	c.last = r
	c.sent = now
	c.busy.Set(1)
	hid.SendUSBPacket(b[:])
}
