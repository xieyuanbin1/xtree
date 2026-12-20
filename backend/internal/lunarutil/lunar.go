package lunarutil

import (
	"errors"
	"fmt"
	"time"

	"github.com/6tail/lunar-go/calendar"

	"xtree/backend/internal/dateutil"
)

const (
	MinYear = 1
	MaxYear = 9999
)

var (
	ErrFormat         = errors.New("农历日期格式不正确，支持 YYYY、YYYY-MM、YYYY-MM-DD")
	ErrOutOfRange     = errors.New("农历日期超出支持范围")
	ErrInvalidMonth   = errors.New("农历月份不合法")
	ErrInvalidDay     = errors.New("农历日期不合法")
	ErrIncompleteDate = errors.New("农历日期需为完整年月日")
	ErrLeapNeedsMonth = errors.New("农历闰月仅支持月或日精度")
	ErrFuture         = errors.New("出生日期不能晚于今天")
	ErrInvalidSolar   = errors.New("公历日期不合法")
)

var chineseMonths = [...]string{"", "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"}

// Date represents a lunar date with optional month/day precision.
// Month and Day are 0 when that precision is not provided.
type Date struct {
	Year  int
	Month int
	Day   int
	Leap  bool
}

func (d Date) HasMonth() bool { return d.Month > 0 }
func (d Date) HasDay() bool   { return d.Day > 0 }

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

// Parse validates the syntactic format of a lunar date and attaches the leap flag.
// Format follows YYYY / YYYY-MM / YYYY-MM-DD using lunar year, month and day.
// Leap month existence, actual month day count and future-date checks are done by Validate.
func Parse(s string, leap bool) (Date, error) {
	var d Date
	d.Leap = leap
	switch len(s) {
	case 4:
		if !isDigits(s) {
			return Date{}, ErrFormat
		}
		y := atoi(s)
		if y < MinYear || y > MaxYear {
			return Date{}, ErrOutOfRange
		}
		d.Year = y
	case 7:
		if s[4] != '-' || !isDigits(s[:4]) || !isDigits(s[5:]) {
			return Date{}, ErrFormat
		}
		y, m := atoi(s[:4]), atoi(s[5:])
		if y < MinYear || y > MaxYear {
			return Date{}, ErrOutOfRange
		}
		if m < 1 || m > 12 {
			return Date{}, ErrInvalidMonth
		}
		d.Year, d.Month = y, m
	case 10:
		if s[4] != '-' || s[7] != '-' || !isDigits(s[:4]) || !isDigits(s[5:7]) || !isDigits(s[8:]) {
			return Date{}, ErrFormat
		}
		y, m, day := atoi(s[:4]), atoi(s[5:7]), atoi(s[8:])
		if y < MinYear || y > MaxYear {
			return Date{}, ErrOutOfRange
		}
		if m < 1 || m > 12 {
			return Date{}, ErrInvalidMonth
		}
		if day < 1 || day > 30 {
			return Date{}, ErrInvalidDay
		}
		d.Year, d.Month, d.Day = y, m, day
	default:
		return Date{}, ErrFormat
	}
	if d.Leap && !d.HasMonth() {
		return Date{}, ErrLeapNeedsMonth
	}
	return d, nil
}

func catchPanic(errOut error, fn func()) (err error) {
	defer func() {
		if recover() != nil {
			err = errOut
		}
	}()
	fn()
	return nil
}

func getLunarYear(year int) (*calendar.LunarYear, error) {
	if year < MinYear || year > MaxYear {
		return nil, ErrOutOfRange
	}
	var y *calendar.LunarYear
	if err := catchPanic(ErrOutOfRange, func() { y = calendar.NewLunarYear(year) }); err != nil {
		return nil, err
	}
	if y == nil {
		return nil, ErrOutOfRange
	}
	return y, nil
}

// LeapMonth returns the leap month number of the lunar year, or 0 if none.
func LeapMonth(year int) (int, error) {
	y, err := getLunarYear(year)
	if err != nil {
		return 0, err
	}
	return y.GetLeapMonth(), nil
}

// MonthDayCount returns the actual number of days (29 or 30) in a lunar month,
// including leap months.
func MonthDayCount(year, month int, leap bool) (int, error) {
	if year < MinYear || year > MaxYear {
		return 0, ErrOutOfRange
	}
	if month < 1 || month > 12 {
		return 0, ErrInvalidMonth
	}
	y, err := getLunarYear(year)
	if err != nil {
		return 0, err
	}
	if leap && y.GetLeapMonth() != month {
		return 0, fmt.Errorf("该年没有闰%s月", chineseMonths[month])
	}
	signed := month
	if leap {
		signed = -signed
	}
	m := y.GetMonth(signed)
	if m == nil {
		return 0, ErrOutOfRange
	}
	return m.GetDayCount(), nil
}

func validateCalendar(d Date) error {
	if d.Year < MinYear || d.Year > MaxYear {
		return ErrOutOfRange
	}
	if !d.HasMonth() {
		if d.Day != 0 {
			return ErrInvalidDay
		}
		if d.Leap {
			return ErrLeapNeedsMonth
		}
		if _, err := getLunarYear(d.Year); err != nil {
			return err
		}
		return nil
	}
	if d.Month < 1 || d.Month > 12 {
		return ErrInvalidMonth
	}
	if d.Day < 0 || d.Day > 30 {
		return ErrInvalidDay
	}
	y, err := getLunarYear(d.Year)
	if err != nil {
		return err
	}
	if d.Leap && y.GetLeapMonth() != d.Month {
		return fmt.Errorf("该年没有闰%s月", chineseMonths[d.Month])
	}
	if d.Day > 0 {
		signed := d.Month
		if d.Leap {
			signed = -signed
		}
		m := y.GetMonth(signed)
		if m == nil {
			return ErrOutOfRange
		}
		if d.Day > m.GetDayCount() {
			if d.Day == 30 {
				return errors.New("农历该月没有三十日")
			}
			return fmt.Errorf("农历该月没有第%d日", d.Day)
		}
	}
	return nil
}

func compareDates(a, b Date) int {
	if a.Year != b.Year {
		if a.Year < b.Year {
			return -1
		}
		return 1
	}
	if !a.HasMonth() || !b.HasMonth() {
		return 0
	}
	if a.Month != b.Month {
		if a.Month < b.Month {
			return -1
		}
		return 1
	}
	if a.Leap != b.Leap {
		if !a.Leap {
			return -1
		}
		return 1
	}
	if !a.HasDay() || !b.HasDay() {
		return 0
	}
	if a.Day != b.Day {
		if a.Day < b.Day {
			return -1
		}
		return 1
	}
	return 0
}

// Validate checks leap month existence, actual month day count and that the lunar
// date is not later than today's lunar date (compared using common known precision).
func Validate(d Date, now time.Time) error {
	if err := validateCalendar(d); err != nil {
		return err
	}
	today, err := FromSolar(fmt.Sprintf("%04d-%02d-%02d", now.Year(), int(now.Month()), now.Day()))
	if err != nil {
		return err
	}
	if compareDates(d, today) > 0 {
		return ErrFuture
	}
	return nil
}

// ValidateBirthDate parses and validates a lunar birth date string.
func ValidateBirthDate(s string, leap bool, now time.Time) (Date, error) {
	d, err := Parse(s, leap)
	if err != nil {
		return Date{}, err
	}
	if err := Validate(d, now); err != nil {
		return Date{}, err
	}
	return d, nil
}

// ToSolar converts a complete lunar date (year, month, day, optional leap month)
// to a solar date string in YYYY-MM-DD format.
func ToSolar(d Date) (string, error) {
	if !d.HasMonth() || !d.HasDay() {
		return "", ErrIncompleteDate
	}
	if err := validateCalendar(d); err != nil {
		return "", err
	}
	signed := d.Month
	if d.Leap {
		signed = -signed
	}
	var solar *calendar.Solar
	if err := catchPanic(ErrOutOfRange, func() {
		solar = calendar.NewLunarFromYmd(d.Year, signed, d.Day).GetSolar()
	}); err != nil {
		return "", err
	}
	if solar == nil || solar.GetYear() < MinYear || solar.GetYear() > MaxYear {
		return "", ErrOutOfRange
	}
	return fmt.Sprintf("%04d-%02d-%02d", solar.GetYear(), solar.GetMonth(), solar.GetDay()), nil
}

// FromSolar converts a complete solar date string in YYYY-MM-DD format to a lunar Date.
func FromSolar(s string) (Date, error) {
	p, err := dateutil.Parse(s)
	if err != nil || len(s) != 10 || p.Day == 0 {
		return Date{}, ErrInvalidSolar
	}
	var lunar *calendar.Lunar
	if err := catchPanic(ErrInvalidSolar, func() {
		lunar = calendar.NewSolarFromYmd(p.Year, p.Month, p.Day).GetLunar()
	}); err != nil {
		return Date{}, err
	}
	if lunar == nil {
		return Date{}, ErrInvalidSolar
	}
	year := lunar.GetYear()
	if year < MinYear || year > MaxYear {
		return Date{}, ErrOutOfRange
	}
	month := lunar.GetMonth()
	leap := month < 0
	if leap {
		month = -month
	}
	return Date{Year: year, Month: month, Day: lunar.GetDay(), Leap: leap}, nil
}
