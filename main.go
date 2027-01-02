//go:build rp2040

// The TUP (The Tiny USB Proxy): a USB keyboard proxy with macros. See README.md.
package main

import (
	"machine"
	"time"

	piousb "github.com/jespino/tinygo-pio-usb"
	"github.com/jespino/tinygo-pio-usb/usbhost"

	"github.com/jespino/the-tup/macro"
)

var (
	engine macro.Engine
	store  = macro.NewStore(machine.Flash)
	light  led
	boot   button
)

func main() {
	piousb.SetSystemClock()
	if err := light.configure(); err != nil {
		println("LED:", err.Error())
	}
	macros := store.Load()
	engine.SetMacros(macros)
	println("macros:", len(macros))

	usb := piousb.New()
	if err := usb.Configure(piousb.Config{DP: pinDP}); err != nil {
		for {
			println("USB host:", err.Error())
			light.show(yellow, time.Second)
			light.update(macro.Running, time.Now())
			time.Sleep(time.Second)
		}
	}
	host := usbhost.New(usb)
	for {
		if host.Connected() {
			if err := serve(host, &engine, idle); err != nil {
				println("keyboard:", err.Error())
			}
			engine.Release(time.Now()) // do not leave keys pressed
		}
		for i := 0; i < 100; i++ {
			idle()
			time.Sleep(time.Millisecond)
		}
	}
}

// idle does everything but reading the keyboard.
func idle() {
	now := time.Now()
	pc.update(&engine, now)
	if boot.clicked(now) {
		click()
	}
	light.update(engine.Mode(), now)
}

func click() {
	macros, changed, err := engine.Click()
	if changed {
		if err = store.Save(macros); err == nil {
			engine.SetMacros(macros)
			light.show(green, 500*time.Millisecond)
			println("macros:", len(macros))
		}
	}
	if err != nil {
		light.show(yellow, 1500*time.Millisecond)
		println(err.Error())
	}
}
