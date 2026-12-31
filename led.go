//go:build rp2040

package main

import (
	"machine"
	"time"

	"github.com/tinygo-org/pio/rp2-pio"
	"github.com/tinygo-org/pio/rp2-pio/piolib"

	"github.com/jespino/usb-keyboard-proxy/macro"
)

type color struct{ r, g, b uint8 }

var (
	off    = color{}
	red    = color{r: 40}
	green  = color{g: 40}
	yellow = color{r: 40, g: 25}
)

const blink = 250 * time.Millisecond

// led is the RGB LED. It uses PIO1, because the USB driver needs all of PIO0.
type led struct {
	ws      *piolib.WS2812B
	now     color
	message color // shown until the given time
	until   time.Time
}

func (l *led) configure() error {
	if pinLEDPower != machine.NoPin {
		pinLEDPower.Configure(machine.PinConfig{Mode: machine.PinOutput})
		pinLEDPower.High()
		time.Sleep(time.Millisecond)
	}
	ws, err := piolib.NewWS2812B(pio.PIO1.StateMachine(0), pinLED)
	if err != nil {
		return err
	}
	l.ws = ws
	ws.PutRGB(0, 0, 0)
	return nil
}

// show shows a color for some time.
func (l *led) show(c color, d time.Duration) {
	l.message = c
	l.until = time.Now().Add(d)
}

func (l *led) update(mode macro.Mode, now time.Time) {
	c := off
	switch {
	case mode == macro.Choosing:
		c = red
	case mode == macro.Recording:
		if now.UnixNano()/int64(blink)%2 == 0 {
			c = red
		}
	case now.Before(l.until):
		c = l.message
	}
	if c != l.now && l.ws != nil {
		l.now = c
		if ledRGB {
			c.r, c.g = c.g, c.r // PutRGB sends green first
		}
		l.ws.PutRGB(c.r, c.g, c.b)
	}
}
