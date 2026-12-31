//go:build xiao_rp2040

package main

import "machine"

const (
	// D+ is the pin D10 and D- is the next GPIO, which is the pin D9.
	pinDP = machine.D10

	pinLED      = machine.NEOPIXEL
	pinLEDPower = machine.NEOPIXEL_POWER
	ledRGB      = false
)
