declare module 'lunar-javascript' {
  export class Solar {
    static fromYmd(year: number, month: number, day: number): Solar
    static fromDate(date: Date): Solar
    getYear(): number
    getMonth(): number
    getDay(): number
    getLunar(): Lunar
    toYmd(): string
  }

  export class Lunar {
    static fromYmd(year: number, month: number, day: number): Lunar
    getYear(): number
    getMonth(): number
    getDay(): number
    getSolar(): Solar
  }

  export class LunarMonth {
    getYear(): number
    getMonth(): number
    getDayCount(): number
    isLeap(): boolean
  }

  export class LunarYear {
    static fromYear(year: number): LunarYear
    getLeapMonth(): number
    getMonth(month: number): LunarMonth | null
  }
}
