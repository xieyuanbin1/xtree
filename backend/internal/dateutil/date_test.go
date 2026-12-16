package dateutil

import (
	"testing"
	"time"
)

func TestParse(t *testing.T) {
	valid := []string{"1990", "1990-05", "1990-05-20", "2000-02-29"}
	for _, s := range valid {
		if _, err := Parse(s); err != nil {
			t.Fatalf("Parse(%q) unexpected error: %v", s, err)
		}
	}
	invalid := []string{"", "90", "1990-13", "1990-02-30", "2001-02-29", "1990/05/20", "1990-5-1", "abcd"}
	for _, s := range invalid {
		if _, err := Parse(s); err == nil {
			t.Fatalf("Parse(%q) expected error", s)
		}
	}
}

func TestComparePartial(t *testing.T) {
	mustParse := func(s string) Parts {
		p, err := Parse(s)
		if err != nil {
			t.Fatal(err)
		}
		return p
	}
	cases := []struct {
		a, b string
		want int
	}{
		{"1990", "1991", -1},
		{"1990-06", "1990-05", 1},
		{"1990-05-02", "1990-05-01", 1},
		{"1990", "1990-05", 0},
		{"1990", "1990-05-20", 0},
		{"1990-05", "1990-05-20", 0},
		{"1990-05-20", "1990-05-20", 0},
	}
	for _, c := range cases {
		if got := Compare(mustParse(c.a), mustParse(c.b)); got != c.want {
			t.Fatalf("Compare(%s,%s)=%d want %d", c.a, c.b, got, c.want)
		}
	}
}

func TestValidateNotFuture(t *testing.T) {
	today := time.Date(2026, 12, 16, 10, 0, 0, 0, time.UTC)
	for _, s := range []string{"2026-12-16", "2026-12", "2026", "2027"} {
		err := ValidateNotFuture(s, today)
		if s == "2027" {
			if err == nil {
				t.Fatalf("ValidateNotFuture(%s) expected error", s)
			}
			continue
		}
		if err != nil {
			t.Fatalf("ValidateNotFuture(%s) unexpected error: %v", s, err)
		}
	}
	if err := ValidateNotFuture("2026-12-17", today); err == nil {
		t.Fatal("expected error for tomorrow")
	}
}
