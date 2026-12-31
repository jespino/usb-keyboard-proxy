//go:build rp2040

package main

import (
	"errors"
	"time"

	"github.com/jespino/tinygo-pio-usb/usbhost"

	"github.com/jespino/usb-keyboard-proxy/macro"
)

var errNotKeyboard = errors.New("the device is not a keyboard")

// HID requests.
const (
	toInterface = 0x21
	setReport   = 0x09
	setIdle     = 0x0a
	setProtocol = 0x0b
	ledReport   = 0x0200
)

// serve passes keys to the engine until the keyboard fails or is disconnected.
// It calls idle all the time.
func serve(host *usbhost.Host, engine *macro.Engine, idle func()) error {
	dev, err := host.Enumerate()
	if err != nil {
		return err
	}
	number, input := findKeyboard(dev)
	if input == nil {
		println(errNotKeyboard.Error())
		for host.Connected() { // wait for another device
			idle()
			time.Sleep(time.Millisecond)
		}
		return usbhost.ErrDisconnected
	}
	if err := dev.SetConfiguration(dev.Config[5]); err != nil {
		return err
	}
	// In the boot protocol, reports have a fixed format.
	_, err = dev.Control(usbhost.Setup{RequestType: toInterface, Request: setProtocol, Index: number}, nil)
	if err != nil {
		return err
	}
	// Report only changes. This request is optional.
	_, err = dev.Control(usbhost.Setup{RequestType: toInterface, Request: setIdle, Index: number}, nil)
	if err != nil && err != usbhost.ErrStall {
		return err
	}
	println("keyboard ready")

	var buf [64]byte
	leds := ^pc.leds.Get()
	for host.Connected() {
		idle()
		if l := pc.leds.Get(); l != leds {
			leds = l
			buf[0] = l
			_, err := dev.Control(usbhost.Setup{
				RequestType: toInterface, Request: setReport, Value: ledReport, Index: number, Length: 1,
			}, buf[:1])
			if err != nil && err != usbhost.ErrStall {
				return err
			}
		}
		if !engine.Ready() {
			time.Sleep(time.Millisecond)
			continue
		}
		n, err := input.Poll(buf[:])
		switch {
		case err == usbhost.ErrNAK:
			time.Sleep(time.Millisecond)
		case err != nil:
			return err
		case n >= len(macro.Report{}):
			var r macro.Report
			copy(r[:], buf[:])
			engine.Update(r, time.Now())
		}
	}
	return usbhost.ErrDisconnected
}

// findKeyboard returns the interface number and the endpoint of a keyboard.
func findKeyboard(dev *usbhost.Device) (uint16, *usbhost.Endpoint) {
	for _, i := range dev.Interfaces {
		if i.Class != 3 || i.SubClass != 1 || i.Protocol != 1 || i.Alternate != 0 {
			continue
		}
		for _, e := range i.Endpoints {
			if e.IsIn() && e.Type == usbhost.Interrupt {
				return uint16(i.Number), e
			}
		}
	}
	return 0, nil
}
