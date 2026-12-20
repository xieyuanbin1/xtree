package lunarutil

import (
	"errors"
	"strings"
	"testing"
	"time"
)

func TestKnownFixtures(t *testing.T) {
	solar, err := ToSolar(Date{Year: 2020, Month: 4, Day: 1, Leap: true})
	if err != nil || solar != "2020-05-23" {
		t.Fatalf("ToSolar(2020 leap 4-1) = %q, %v; want 2020-05-23", solar, err)
	}
	got, err := FromSolar("2020-05-23")
	if err != nil || got != (Date{Year: 2020, Month: 4, Day: 1, Leap: true}) {
		t.Fatalf("FromSolar(2020-05-23) = %+v, %v; want 2020 leap 4-1", got, err)
	}

	solar, err = ToSolar(Date{Year: 2024, Month: 1, Day: 1})
	if err != nil || solar != "2024-02-10" {
		t.Fatalf("ToSolar(2024 1-1) = %q, %v; want 2024-02-10", solar, err)
	}
	got, err = FromSolar("2024-02-10")
	if err != nil || got != (Date{Year: 2024, Month: 1, Day: 1}) {
		t.Fatalf("FromSolar(2024-02-10) = %+v, %v; want 2024 1-1", got, err)
	}

	solar, err = ToSolar(Date{Year: 1990, Month: 5, Day: 8, Leap: true})
	if err != nil || solar != "1990-06-30" {
		t.Fatalf("ToSolar(1990 leap 5-8) = %q, %v; want 1990-06-30", solar, err)
	}
	got, err = FromSolar("1990-06-30")
	if err != nil || got != (Date{Year: 1990, Month: 5, Day: 8, Leap: true}) {
		t.Fatalf("FromSolar(1990-06-30) = %+v, %v; want 1990 leap 5-8", got, err)
	}
}

func TestParsePrecisions(t *testing.T) {
	cases := []struct {
		s    string
		leap bool
		want Date
	}{
		{"1990", false, Date{Year: 1990}},
		{"1990-05", false, Date{Year: 1990, Month: 5}},
		{"2020-04", true, Date{Year: 2020, Month: 4, Leap: true}},
		{"2020-04-01", true, Date{Year: 2020, Month: 4, Day: 1, Leap: true}},
		{"2024-02-30", false, Date{Year: 2024, Month: 2, Day: 30}},
	}
	for _, c := range cases {
		got, err := Parse(c.s, c.leap)
		if err != nil {
			t.Fatalf("Parse(%q, %v) unexpected error: %v", c.s, c.leap, err)
		}
		if got != c.want {
			t.Fatalf("Parse(%q, %v) = %+v; want %+v", c.s, c.leap, got, c.want)
		}
	}

	if _, err := Parse("2020", true); !errors.Is(err, ErrLeapNeedsMonth) {
		t.Fatalf("Parse year precision with leap: got %v, want ErrLeapNeedsMonth", err)
	}

	invalid := []struct {
		s    string
		leap bool
		want error
	}{
		{"", false, ErrFormat},
		{"90", false, ErrFormat},
		{"2020-1", false, ErrFormat},
		{"2020-01-1", false, ErrFormat},
		{"2020/01/01", false, ErrFormat},
		{"abcd", false, ErrFormat},
		{"0000", false, ErrOutOfRange},
		{"2020-00", false, ErrInvalidMonth},
		{"2020-13", false, ErrInvalidMonth},
		{"2020-01-00", false, ErrInvalidDay},
		{"2020-01-31", false, ErrInvalidDay},
	}
	for _, c := range invalid {
		if _, err := Parse(c.s, c.leap); !errors.Is(err, c.want) {
			t.Fatalf("Parse(%q) error = %v; want %v", c.s, err, c.want)
		}
	}
}

func TestLeapMonthAndDayCount(t *testing.T) {
	leap, err := LeapMonth(2020)
	if err != nil || leap != 4 {
		t.Fatalf("LeapMonth(2020) = %d, %v; want 4", leap, err)
	}
	leap, err = LeapMonth(2024)
	if err != nil || leap != 0 {
		t.Fatalf("LeapMonth(2024) = %d, %v; want 0", leap, err)
	}
	leap, err = LeapMonth(1990)
	if err != nil || leap != 5 {
		t.Fatalf("LeapMonth(1990) = %d, %v; want 5", leap, err)
	}

	// 2024 month 1 is a small month (29 days); month 2 has 30 days.
	if n, err := MonthDayCount(2024, 1, false); err != nil || n != 29 {
		t.Fatalf("MonthDayCount(2024,1,false) = %d, %v; want 29", n, err)
	}
	if n, err := MonthDayCount(2024, 2, false); err != nil || n != 30 {
		t.Fatalf("MonthDayCount(2024,2,false) = %d, %v; want 30", n, err)
	}
	// 2020 regular month 4 has 30 days, leap month 4 has 29 days.
	if n, err := MonthDayCount(2020, 4, false); err != nil || n != 30 {
		t.Fatalf("MonthDayCount(2020,4,false) = %d, %v; want 30", n, err)
	}
	if n, err := MonthDayCount(2020, 4, true); err != nil || n != 29 {
		t.Fatalf("MonthDayCount(2020,4,true) = %d, %v; want 29", n, err)
	}
	if _, err := MonthDayCount(2020, 5, true); err == nil || !strings.Contains(err.Error(), "没有闰五月") {
		t.Fatalf("MonthDayCount(2020,5,true) error = %v; want missing leap month", err)
	}
	if _, err := MonthDayCount(0, 1, false); !errors.Is(err, ErrOutOfRange) {
		t.Fatalf("MonthDayCount year 0 error = %v; want ErrOutOfRange", err)
	}
}

func TestValidate(t *testing.T) {
	now := time.Date(2026, 12, 20, 10, 0, 0, 0, time.UTC)
	// 2026-12-20 is lunar 2026-11-12.
	today, err := FromSolar("2026-12-20")
	if err != nil {
		t.Fatal(err)
	}
	if today != (Date{Year: 2026, Month: 11, Day: 12}) {
		t.Fatalf("unexpected today lunar: %+v", today)
	}

	valid := []struct {
		s    string
		leap bool
	}{
		{"2026", false},
		{"2026-11", false},
		{"2026-11-12", false},
		{"2020-04-01", true},
		{"2024-01-01", false},
		{"2024-02-30", false},
		{"1990-05", true},
		{"1990-05-08", true},
	}
	for _, c := range valid {
		if _, err := ValidateBirthDate(c.s, c.leap, now); err != nil {
			t.Fatalf("ValidateBirthDate(%q, %v) unexpected error: %v", c.s, c.leap, err)
		}
	}

	if _, err := ValidateBirthDate("2026-11-13", false, now); !errors.Is(err, ErrFuture) {
		t.Fatalf("tomorrow day error = %v; want ErrFuture", err)
	}
	if _, err := ValidateBirthDate("2026-12", false, now); !errors.Is(err, ErrFuture) {
		t.Fatalf("future month error = %v; want ErrFuture", err)
	}
	if _, err := ValidateBirthDate("2027", false, now); !errors.Is(err, ErrFuture) {
		t.Fatalf("future year error = %v; want ErrFuture", err)
	}

	invalid := []struct {
		s    string
		leap bool
		want string
	}{
		{"2024-01-01", true, "该年没有闰正月"},
		{"2024-05-01", true, "该年没有闰五月"},
		{"2024-01-30", false, "农历该月没有三十日"},
		{"2020-04-30", true, "农历该月没有三十日"},
		{"1990-05-30", true, "农历该月没有三十日"},
		{"2020", true, "闰月仅支持月或日精度"},
	}
	for _, c := range invalid {
		_, err := ValidateBirthDate(c.s, c.leap, now)
		if err == nil || !strings.Contains(err.Error(), c.want) {
			t.Fatalf("ValidateBirthDate(%q, %v) error = %v; want containing %q", c.s, c.leap, err, c.want)
		}
	}

	// Future comparison must account for leap month ordering.
	regularDaySolar, err := ToSolar(Date{Year: 2020, Month: 4, Day: 15})
	if err != nil {
		t.Fatal(err)
	}
	nowRegular, _ := time.Parse("2006-01-02", regularDaySolar)
	if _, err := ValidateBirthDate("2020-04-15", false, nowRegular); err != nil {
		t.Fatalf("regular month date on same day should be valid: %v", err)
	}
	if _, err := ValidateBirthDate("2020-04-16", false, nowRegular); !errors.Is(err, ErrFuture) {
		t.Fatalf("next day in regular month error = %v; want ErrFuture", err)
	}
	if _, err := ValidateBirthDate("2020-04-01", true, nowRegular); !errors.Is(err, ErrFuture) {
		t.Fatalf("leap month on regular month day error = %v; want ErrFuture", err)
	}

	// Out-of-range constructed dates.
	if err := Validate(Date{Year: 0, Month: 1, Day: 1}, now); !errors.Is(err, ErrOutOfRange) {
		t.Fatalf("year 0 Validate error = %v; want ErrOutOfRange", err)
	}
	if err := Validate(Date{Year: 2024, Day: 1}, now); !errors.Is(err, ErrInvalidDay) {
		t.Fatalf("day without month Validate error = %v; want ErrInvalidDay", err)
	}
}

func TestToSolarValidationAndRange(t *testing.T) {
	if _, err := ToSolar(Date{Year: 2020}); !errors.Is(err, ErrIncompleteDate) {
		t.Fatalf("ToSolar year precision error = %v; want ErrIncompleteDate", err)
	}
	if _, err := ToSolar(Date{Year: 2024, Month: 1, Day: 30}); err == nil || !strings.Contains(err.Error(), "没有三十日") {
		t.Fatalf("ToSolar small month day 30 error = %v", err)
	}
	if _, err := ToSolar(Date{Year: 2024, Month: 1, Day: 1, Leap: true}); err == nil || !strings.Contains(err.Error(), "没有闰正月") {
		t.Fatalf("ToSolar invalid leap error = %v", err)
	}
	if _, err := ToSolar(Date{Year: 9999, Month: 12, Day: 29}); !errors.Is(err, ErrOutOfRange) {
		t.Fatalf("ToSolar beyond solar range error = %v; want ErrOutOfRange", err)
	}
	if _, err := ToSolar(Date{Year: 0, Month: 1, Day: 1}); !errors.Is(err, ErrOutOfRange) {
		t.Fatalf("ToSolar year 0 error = %v; want ErrOutOfRange", err)
	}
}

func TestFromSolarValidation(t *testing.T) {
	invalid := []string{"", "2024", "2024-02", "2024-02-30", "2024/02/10", "1582-10-10"}
	for _, s := range invalid {
		if _, err := FromSolar(s); err == nil {
			t.Fatalf("FromSolar(%q) expected error", s)
		}
	}
	if _, err := FromSolar("0001-01-01"); !errors.Is(err, ErrOutOfRange) {
		t.Fatalf("FromSolar(0001-01-01) error = %v; want ErrOutOfRange", err)
	}
}
