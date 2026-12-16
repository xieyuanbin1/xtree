package dateutil

import (
	"errors"
	"time"
)

var ErrInvalidDate = errors.New("日期格式不正确，支持 YYYY、YYYY-MM、YYYY-MM-DD")

type Parts struct {
	Year  int
	Month int
	Day   int
}

func isDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func atoi(s string) int {
	n := 0
	for i := 0; i < len(s); i++ {
		n = n*10 + int(s[i]-'0')
	}
	return n
}

func isLeapYear(y int) bool {
	return y%4 == 0 && (y%100 != 0 || y%400 == 0)
}

func daysInMonth(y, m int) int {
	switch m {
	case 1, 3, 5, 7, 8, 10, 12:
		return 31
	case 4, 6, 9, 11:
		return 30
	case 2:
		if isLeapYear(y) {
			return 29
		}
		return 28
	}
	return 0
}

func Parse(s string) (Parts, error) {
	switch len(s) {
	case 4:
		if !isDigits(s) {
			return Parts{}, ErrInvalidDate
		}
		y := atoi(s)
		if y < 1 {
			return Parts{}, ErrInvalidDate
		}
		return Parts{Year: y}, nil
	case 7:
		if s[4] != '-' || !isDigits(s[:4]) || !isDigits(s[5:]) {
			return Parts{}, ErrInvalidDate
		}
		y, m := atoi(s[:4]), atoi(s[5:])
		if y < 1 || m < 1 || m > 12 {
			return Parts{}, ErrInvalidDate
		}
		return Parts{Year: y, Month: m}, nil
	case 10:
		if s[4] != '-' || s[7] != '-' || !isDigits(s[:4]) || !isDigits(s[5:7]) || !isDigits(s[8:]) {
			return Parts{}, ErrInvalidDate
		}
		y, m, d := atoi(s[:4]), atoi(s[5:7]), atoi(s[8:])
		if y < 1 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m) {
			return Parts{}, ErrInvalidDate
		}
		return Parts{Year: y, Month: m, Day: d}, nil
	default:
		return Parts{}, ErrInvalidDate
	}
}

// Compare 仅比较双方均已知的精度；无法判定时返回 0。
func Compare(a, b Parts) int {
	if a.Year != b.Year {
		if a.Year < b.Year {
			return -1
		}
		return 1
	}
	if a.Month != 0 && b.Month != 0 && a.Month != b.Month {
		if a.Month < b.Month {
			return -1
		}
		return 1
	}
	if a.Day != 0 && b.Day != 0 && a.Day != b.Day {
		if a.Day < b.Day {
			return -1
		}
		return 1
	}
	return 0
}

func ValidateNotFuture(s string, today time.Time) error {
	p, err := Parse(s)
	if err != nil {
		return err
	}
	t := Parts{Year: today.Year(), Month: int(today.Month()), Day: today.Day()}
	if Compare(p, t) > 0 {
		return errors.New("日期不能晚于今天")
	}
	return nil
}
