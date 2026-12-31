//go:build rp2040

package main

import (
	"device/rp"
	"runtime/interrupt"
	"time"
	_ "unsafe" // for go:section
)

// The BOOT button connects the chip select of the flash memory to GND. To read
// it, that pin becomes an input for a moment. The program is in the flash, so
// meanwhile only code in RAM can run, and interrupts must be disabled.

const (
	overrideMask    = rp.IO_QSPI_GPIO_QSPI_SS_CTRL_OEOVER_Msk
	overrideDisable = 2 << rp.IO_QSPI_GPIO_QSPI_SS_CTRL_OEOVER_Pos
	chipSelect      = 1 << 1
)

//go:section .ramfuncs
//go:noinline
func readChipSelect() uint32 {
	ctrl := rp.IO_QSPI.GPIO_QSPI_SS_CTRL.Get()
	rp.IO_QSPI.GPIO_QSPI_SS_CTRL.Set(ctrl&^overrideMask | overrideDisable)
	// Wait 5 µs for the pull-up.
	for start := rp.TIMER.TIMERAWL.Get(); rp.TIMER.TIMERAWL.Get()-start < 6; {
	}
	in := rp.SIO.GPIO_HI_IN.Get()
	rp.IO_QSPI.GPIO_QSPI_SS_CTRL.Set(ctrl)
	return in
}

const (
	buttonPeriod  = 5 * time.Millisecond
	buttonSamples = 4 // equal samples to accept a change
)

type button struct {
	next    time.Time
	pressed bool
	changes uint8
}

// clicked reports whether the button has just been pressed.
func (b *button) clicked(now time.Time) bool {
	if now.Before(b.next) {
		return false
	}
	b.next = now.Add(buttonPeriod)
	state := interrupt.Disable()
	in := readChipSelect()
	interrupt.Restore(state)
	if pressed := in&chipSelect == 0; pressed == b.pressed {
		b.changes = 0
		return false
	}
	if b.changes++; b.changes < buttonSamples {
		return false
	}
	b.changes = 0
	b.pressed = !b.pressed
	return b.pressed
}
