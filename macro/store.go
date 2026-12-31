package macro

import (
	"encoding/binary"
	"errors"
	"hash/crc32"
)

var (
	// ErrFull means that the macro, or all of them together, are too long.
	ErrFull = errors.New("macro: no space left")
	// ErrFlash means that the data could not be read back after writing it.
	ErrFlash = errors.New("macro: the flash memory was not written")
)

// Flash is the part of machine.BlockDevice that a Store needs.
type Flash interface {
	ReadAt(p []byte, off int64) (int, error)
	WriteAt(p []byte, off int64) (int, error)
	Size() int64
	EraseBlockSize() int64
	EraseBlocks(start, count int64) error
}

// A Store keeps macros in the last 32 KiB of the flash memory, far from the
// program, so they survive an update of the firmware.
//
// There are two slots, and each Save uses the one with the oldest data. If the
// power fails while writing, the other slot still has the previous macros.
//
// A slot has a header (magic, sequence number, length and CRC of the sequence
// number and the data), the number of macros, and for each one: modifiers, key,
// number of keys (16 bits) and keys. Numbers are little endian.
type Store struct {
	flash    Flash
	slot     int64 // the one with the current data
	sequence uint32
}

const (
	slotSize   = 16 << 10
	headerSize = 16
	magic      = 0x314d424b // "KBM1"
)

// NewStore returns a store in the given memory.
func NewStore(f Flash) *Store { return &Store{flash: f, slot: 1} }

func (s *Store) offset(slot int64) int64 { return s.flash.Size() - (2-slot)*slotSize }

// Load reads the macros. It returns none if there is no valid data.
func (s *Store) Load() []Macro {
	var macros []Macro
	found := false
	for slot := int64(0); slot < 2; slot++ {
		seq, m, ok := s.read(slot)
		if ok && (!found || int32(seq-s.sequence) > 0) {
			found = true
			s.slot, s.sequence, macros = slot, seq, m
		}
	}
	return macros
}

// Save writes the macros. If it fails, the previous ones are still stored.
func (s *Store) Save(macros []Macro) error {
	b := make([]byte, headerSize, 256)
	b = binary.LittleEndian.AppendUint16(b, uint16(len(macros)))
	for _, m := range macros {
		b = append(b, m.Modifiers, m.Key)
		b = binary.LittleEndian.AppendUint16(b, uint16(len(m.Keys)))
		b = append(b, m.Keys...)
		if len(b) > slotSize {
			return ErrFull
		}
	}
	seq := s.sequence + 1
	binary.LittleEndian.PutUint32(b[0:], magic)
	binary.LittleEndian.PutUint32(b[4:], seq)
	binary.LittleEndian.PutUint32(b[8:], uint32(len(b)-headerSize))
	binary.LittleEndian.PutUint32(b[12:], checksum(b))

	slot := 1 - s.slot
	off := s.offset(slot)
	block := s.flash.EraseBlockSize()
	// One block at a time, because interrupts are disabled during each one.
	for o := int64(0); o < int64(len(b)); o += block {
		if err := s.flash.EraseBlocks((off+o)/block, 1); err != nil {
			return err
		}
	}
	const page = 256
	for o := 0; o < len(b); o += page {
		end := o + page
		if end > len(b) {
			end = len(b)
		}
		if _, err := s.flash.WriteAt(b[o:end], off+int64(o)); err != nil {
			return err
		}
	}
	if got, _, ok := s.read(slot); !ok || got != seq {
		return ErrFlash
	}
	s.slot, s.sequence = slot, seq
	return nil
}

func checksum(b []byte) uint32 {
	return crc32.Update(crc32.ChecksumIEEE(b[4:8]), crc32.IEEETable, b[headerSize:])
}

func (s *Store) read(slot int64) (seq uint32, macros []Macro, ok bool) {
	var header [headerSize]byte
	off := s.offset(slot)
	if _, err := s.flash.ReadAt(header[:], off); err != nil {
		return 0, nil, false
	}
	length := binary.LittleEndian.Uint32(header[8:])
	if binary.LittleEndian.Uint32(header[0:]) != magic || length < 2 || length > slotSize-headerSize {
		return 0, nil, false
	}
	b := make([]byte, headerSize+length)
	if _, err := s.flash.ReadAt(b, off); err != nil || checksum(b) != binary.LittleEndian.Uint32(b[12:]) {
		return 0, nil, false
	}
	seq = binary.LittleEndian.Uint32(b[4:])
	n := int(binary.LittleEndian.Uint16(b[headerSize:]))
	b = b[headerSize+2:]
	for i := 0; i < n; i++ {
		if len(b) < 4 {
			return 0, nil, false
		}
		size := int(binary.LittleEndian.Uint16(b[2:]))
		if len(b) < 4+size {
			return 0, nil, false
		}
		macros = append(macros, Macro{b[0], b[1], b[4 : 4+size : 4+size]})
		b = b[4+size:]
	}
	return seq, macros, true
}
