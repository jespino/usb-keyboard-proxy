package macro

import (
	"bytes"
	"errors"
	"reflect"
	"testing"
)

// memory behaves like NOR flash: writes can only clear bits.
type memory struct {
	data []byte
	fail int // operations until the power fails, if it is not 0
}

var errPower = errors.New("no power")

func newMemory() *memory { return &memory{data: bytes.Repeat([]byte{0xff}, 40<<10)} }

func (m *memory) Size() int64           { return int64(len(m.data)) }
func (m *memory) EraseBlockSize() int64 { return 4096 }

func (m *memory) ReadAt(p []byte, off int64) (int, error) { return copy(p, m.data[off:]), nil }

func (m *memory) step() error {
	if m.fail > 0 {
		if m.fail--; m.fail == 0 {
			m.fail = -1
		}
	}
	if m.fail < 0 {
		return errPower
	}
	return nil
}

func (m *memory) WriteAt(p []byte, off int64) (int, error) {
	if off%256 != 0 {
		panic("write not aligned")
	}
	if err := m.step(); err != nil {
		p = p[:len(p)/2]
		for i, b := range p {
			m.data[off+int64(i)] &= b
		}
		return len(p), err
	}
	for i, b := range p {
		m.data[off+int64(i)] &= b
	}
	return len(p), nil
}

func (m *memory) EraseBlocks(start, count int64) error {
	if err := m.step(); err != nil {
		return err
	}
	copy(m.data[start*4096:(start+count)*4096], bytes.Repeat([]byte{0xff}, int(count)*4096))
	return nil
}

func sample(n int) (m []Macro) {
	for i := 0; i < n; i++ {
		m = append(m, Macro{uint8(i), uint8(i + 4), bytes.Repeat([]byte{uint8(i)}, 100+i)})
	}
	return m
}

func TestStore(t *testing.T) {
	f := newMemory()
	if m := NewStore(f).Load(); m != nil {
		t.Error("macros in an empty memory:", m)
	}
	for n := 9; n >= 0; n-- { // both slots, several times
		s := NewStore(f)
		s.Load()
		if err := s.Save(sample(n)); err != nil {
			t.Fatal(err)
		}
		if got := NewStore(f).Load(); !reflect.DeepEqual(got, sample(n)) {
			t.Errorf("%d macros: got %v", n, got)
		}
	}
	if !bytes.Equal(f.data[:8<<10], bytes.Repeat([]byte{0xff}, 8<<10)) {
		t.Error("written out of the slots")
	}
}

func TestPowerFailure(t *testing.T) {
	for n := 1; ; n++ {
		f := newMemory()
		s := NewStore(f)
		for i := 1; i <= 2; i++ { // use both slots
			if err := s.Save(sample(50 + i)); err != nil {
				t.Fatal(err)
			}
		}
		f.fail = n
		err := s.Save(sample(60))
		f.fail = 0
		got := NewStore(f).Load()
		if err == nil {
			if n < 20 || !reflect.DeepEqual(got, sample(60)) {
				t.Errorf("failure %d not tested", n)
			}
			return
		}
		if !reflect.DeepEqual(got, sample(52)) {
			t.Fatalf("failure %d: the previous macros are lost", n)
		}
	}
}

func TestStoreFull(t *testing.T) {
	f := newMemory()
	s := NewStore(f)
	if err := s.Save(sample(3)); err != nil {
		t.Fatal(err)
	}
	if err := s.Save(sample(200)); err != ErrFull {
		t.Error("got", err)
	}
	if got := NewStore(f).Load(); len(got) != 3 {
		t.Error("the previous macros are lost")
	}
}
