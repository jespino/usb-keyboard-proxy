//go:build xiao_rp2040

package main

import "machine"

const (
	// D+ is the pin D4 and D- is the next GPIO, which is the pin D5. They are
	// on the other side of the board from 5V and GND.
	pinDP = machine.D4

	pinLED      = machine.NEOPIXEL
	pinLEDPower = machine.NEOPIXEL_POWER
	ledRGB      = false
)
