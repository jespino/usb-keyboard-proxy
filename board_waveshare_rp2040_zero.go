//go:build waveshare_rp2040_zero

package main

import "machine"

const (
	pinDP = machine.GPIO11 // D- is GPIO12

	pinLED      = machine.WS2812
	pinLEDPower = machine.NoPin
	ledRGB      = true // its LED takes red before green
)
