/* Bell to Bell Strategies — Futures Trading Dashboard
   Session-status and countdown helpers. Runs in the browser and in Node. */
(function (root) {
  'use strict';

  var TZ = 'America/New_York';
  var WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  function etParts(date) {
    var fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    var o = {};
    fmt.formatToParts(date).forEach(function (p) {
      if (p.type !== 'literal') o[p.type] = p.value;
    });
    var hour = +o.hour;
    var minute = +o.minute;
    var second = +o.second;
    return {
      weekday: WEEKDAYS[o.weekday],
      year: +o.year,
      month: +o.month,
      day: +o.day,
      hour: hour,
      minute: minute,
      second: second,
      mins: hour * 60 + minute,
      weekdayName: o.weekday
    };
  }

  /* CME Globex hours for NQ/MNQ, in Eastern Time, DST-aware via America/New_York:
     Sunday open 6:00 PM ET; Mon–Thu maintenance halt 5:00–6:00 PM ET;
     Friday close 5:00 PM ET; cash equity / regular hours 9:30 AM–4:00 PM ET.

     Holiday hours: dates and any clock times taken from official CME sources,
     read 12 November 2026, America/New_York:
       https://www.cmegroup.com/trading-hours.html
       and the settlement-notice PDFs linked from that page.
     CME publishes Globex hours in Central Time and notes they are usually
     finalized about two weeks before each holiday. The interactive Globex
     hours table on that page (per-product open/halt/close) could not be
     copied automatically (scripted fetches of the page return the static
     schedules, not the table). Where a clock time is the usual NQ/MNQ
     equity-index pattern and is not printed on the static page or a PDF,
     the entry is marked tentative and the assumption is in `verified`. */
  var HOLIDAY_SOURCE = 'https://www.cmegroup.com/trading-hours.html';
  var HOLIDAYS = [
    {
      id: 'thanksgiving-2026',
      name: 'Thanksgiving',
      y: 2026, m: 11, d: 26,
      kind: 'early_halt',
      haltMins: 13 * 60,
      reopenMins: 18 * 60,
      note: 'Holiday hours: trading halts at 1:00 PM ET and reopens at 6:00 PM ET',
      source: HOLIDAY_SOURCE,
      tentativeClocks: true,
      verified: 'Date listed on the 2026 CME Globex Trading Schedule (Thanksgiving, 26–28 November 2026) at https://www.cmegroup.com/trading-hours.html (read 12 November 2026, America/New_York). Official Thanksgiving settlement PDF (https://www.cmegroup.com/tools-information/holiday-calendar/files/2026/thanksgiving-holiday-settlement-times-2026.pdf): CME will not derive or disseminate settlement prices for CME, CBOT, NYMEX or COMEX on Thursday 26 November. Official 2026 Trading Floor Schedule on the same page: the Chicago trading floor is closed Thursday 26 November. Clock times (1:00 PM ET halt / 6:00 PM ET reopen, i.e. 12:00/17:00 CT) are the usual NQ/MNQ equity-index Globex pattern; CME’s interactive Globex table could not be read, so those clocks are tentative.'
    },
    {
      id: 'thanksgiving-friday-2026',
      name: 'Day after Thanksgiving',
      y: 2026, m: 11, d: 27,
      kind: 'early_close',
      closeMins: 13 * 60 + 15,
      allDayHoliday: true,
      note: 'Holiday hours: early close at 1:15 PM ET, no evening session',
      source: HOLIDAY_SOURCE,
      tentativeClocks: true,
      verified: 'Date listed on the 2026 CME Globex Trading Schedule (Thanksgiving, 26–28 November 2026) at https://www.cmegroup.com/trading-hours.html. Official Thanksgiving settlement PDF: Friday 27 November Equity & Crypto Products settlement at 12:00:00 CT (1:00 PM ET). Official 2026 Trading Floor Schedule: Friday 27 November early close at 12:00 CT. Holiday notes on the same page: day orders after Wednesday 25 November pre-open are for trade date Friday 27 November and work until Friday’s Globex close (so there is a Friday Globex close, and no Friday evening session). The 1:15 PM ET (12:15 CT) Globex close is the usual NQ/MNQ pattern — Globex typically trades 15 minutes past the 12:00 CT equity settlement — and is tentative because the interactive Globex table could not be read. Assumption: NQ/MNQ close at 12:15 CT, not at the 12:00 CT settlement/floor time.'
    },
    {
      id: 'christmas-eve-2026',
      name: 'Christmas Eve',
      y: 2026, m: 12, d: 24,
      kind: 'early_close',
      closeMins: 13 * 60 + 15,
      allDayHoliday: true,
      note: 'Holiday hours: early close at 1:15 PM ET, no evening session (closed until Sunday 6:00 PM ET)',
      source: HOLIDAY_SOURCE,
      tentativeClocks: true,
      verified: 'Date listed on the 2026 CME Globex Trading Schedule (Christmas, 24–26 December 2026) at https://www.cmegroup.com/trading-hours.html. Official Christmas settlement PDF (https://www.cmegroup.com/tools-information/holiday-calendar/files/2026/christmas-holiday-settlement-times-2026.pdf): Thursday 24 December Equity & Crypto Products settlement at 12:00:00 CT (1:00 PM ET); no settlements Friday 25 December. Official 2026 Trading Floor Schedule: Thursday 24 December early close at 12:00 CT; floor closed Friday 25 December. Official ClearPort schedule: does not open Friday 25 December; opens Sunday 27 December at 18:00 ET. Holiday notes: day orders after Wednesday 23 December pre-open work until Thursday 24 December Globex close. The 1:15 PM ET (12:15 CT) Globex close is the usual NQ/MNQ pattern and is tentative; assumption as on the Friday after Thanksgiving. No Thursday evening session: Christmas Day is a closed trade date, and ClearPort/Globex resume Sunday 6:00 PM ET.'
    },
    {
      id: 'christmas-2026',
      name: 'Christmas Day',
      y: 2026, m: 12, d: 25,
      kind: 'closed',
      note: 'Holiday hours: closed for Christmas Day',
      source: HOLIDAY_SOURCE,
      verified: 'Christmas is listed on the 2026 CME Globex Trading Schedule (24–26 December 2026). Official Christmas settlement PDF: no settlements Friday 25 December. Official ClearPort schedule: ClearPort does not open Friday 25 December 2026 and opens Sunday 27 December 2026 at 18:00 ET; the Chicago trading floor is closed that day.'
    },
    {
      id: 'newyear-eve-2026',
      name: "New Year's Eve",
      y: 2026, m: 12, d: 31,
      kind: 'early_close',
      closeMins: 17 * 60,
      allDayHoliday: false,
      note: "Holiday hours: regular close at 5:00 PM ET, no evening session (New Year's Day trade date is closed)",
      source: HOLIDAY_SOURCE,
      tentativeClocks: true,
      verified: 'Date listed on the 2026 CME Globex Trading Schedule (New Year’s, 31 December 2026 – 1 January 2027) at https://www.cmegroup.com/trading-hours.html. Official New Year’s Eve settlement PDF (https://www.cmegroup.com/tools-information/holiday-calendar/files/2026/new-years-eve-holiday-settlement-times-2027.pdf): “All other products will settle at their normal times on December 31st” (equity is not on the early-settlement list), and no settlements Friday 1 January 2027. Holiday notes on the trading-hours page: day orders after Wednesday 30 December pre-open “can continue working until their Thursday December 31st Globex close”; “December 31 TAS: Regular close per each product schedule.” Official ClearPort schedule: does not open Friday 1 January 2027; opens Sunday 3 January 2027 at 18:00 ET. Official Trading Floor Schedule: Thursday 31 December 2026 floor close at 12:00 CT (the pit; this is not taken as the Globex close, because equity settlement is at the normal time). The evening reopen after 5:00 PM ET is treated as cancelled because it would be the Friday 1 January trade date, which is closed, ClearPort/Globex resume Sunday 6:00 PM ET, and day orders run only until Thursday’s Globex close. CME did not print an explicit “no evening session” sentence for 31 December the way it did for Good Friday (“Thursday March 25th all markets have a regular close. No trading for Friday March 26th trade date”), and the interactive Globex table could not be read, so the cancelled evening session is an inference from those official facts and is tentative. Daytime hours are the regular Thursday session (normal equity settlement).'
    },
    {
      id: 'newyear-2027',
      name: "New Year's Day",
      y: 2027, m: 1, d: 1,
      kind: 'closed',
      note: "Holiday hours: closed for New Year's Day",
      source: HOLIDAY_SOURCE,
      verified: "New Year’s is listed on the 2026 CME Globex Trading Schedule (31 December 2026 – 1 January 2027). Official settlement PDF: no settlements Friday 1 January 2027. Official ClearPort schedule: ClearPort does not open Friday 1 January 2027 and opens Sunday 3 January 2027 at 18:00 ET; the Chicago trading floor is closed that day."
    },
    {
      id: 'mlk-2027',
      name: 'Martin Luther King Jr. Day',
      y: 2027, m: 1, d: 18,
      kind: 'early_halt',
      haltMins: 13 * 60,
      reopenMins: 18 * 60,
      note: 'Holiday hours: trading halts at 1:00 PM ET and reopens at 6:00 PM ET (no settlement this day)',
      source: HOLIDAY_SOURCE,
      tentativeClocks: true,
      verified: 'Official 2027 Settlement Notices on https://www.cmegroup.com/trading-hours.html list Dr. Martin Luther King, Jr. for 15–19 January 2027. Official MLK settlement PDF (https://www.cmegroup.com/tools-information/holiday-calendar/files/2027/mlk-day-holiday-settlement-times-2027.pdf): CME Group will not derive or disseminate settlement prices for CME, CBOT, NYMEX or COMEX on Monday 18 January 2027; Friday 15 January is a normal settlement day. Holiday notes on the same page: day orders after Sunday 17 January pre-open are for trade date Tuesday 19 January and work until Tuesday’s Globex close; “Tuesday, January 19th: Regular CME Group Globex close for all products.” Equity futures still trade on Monday (early halt, then the evening reopen for the next trade date). Clock times (1:00 PM ET halt / 6:00 PM ET reopen, 12:00/17:00 CT) are the usual NQ/MNQ equity-index pattern for a no-settlement Monday holiday and are tentative because the interactive Globex table could not be read and CME has not printed those clocks on the static page. MLK 2027 hours are usually finalized about two weeks before the holiday.'
    },
    {
      id: 'goodfriday-eve-2027',
      name: 'Good Friday',
      y: 2027, m: 3, d: 25,
      kind: 'early_close',
      closeMins: 17 * 60,
      allDayHoliday: false,
      note: 'Holiday hours: regular close at 5:00 PM ET, no evening session (Good Friday trade date is closed)',
      source: HOLIDAY_SOURCE,
      verified: 'Official CME Holiday Notes on https://www.cmegroup.com/trading-hours.html: “Thursday March 25th all markets have a regular close.” and “No trading for Friday March 26th trade date in observance of Good Friday.” Regular weekday close for NQ/MNQ is 5:00 PM ET on Fridays; that close is applied here so Thursday evening (Friday’s trade date) does not open.'
    },
    {
      id: 'goodfriday-2027',
      name: 'Good Friday',
      y: 2027, m: 3, d: 26,
      kind: 'closed',
      note: 'Holiday hours: closed for Good Friday',
      source: HOLIDAY_SOURCE,
      verified: 'Official CME Holiday Notes: “No trading for Friday March 26th trade date in observance of Good Friday.”'
    }
  ];

  function holidayOn(p) {
    for (var i = 0; i < HOLIDAYS.length; i++) {
      var h = HOLIDAYS[i];
      if (h.y === p.year && h.m === p.month && h.d === p.day) return h;
    }
    return null;
  }

  function clockLabel(mins) {
    var h = Math.floor(mins / 60);
    var m = mins - h * 60;
    var ap = h >= 12 ? 'PM' : 'AM';
    var hr = h % 12;
    if (hr === 0) hr = 12;
    return hr + ':' + (m < 10 ? '0' : '') + m + ' ' + ap + ' ET';
  }

  function holidayStatus(h, p) {
    var mins = p.mins;
    var out = {
      holiday: true,
      holidayName: h.name,
      holidayNote: 'Holiday hours',
      holidayDetail: h.note,
      source: h.source,
      rth: false,
      tentativeClocks: !!h.tentativeClocks
    };
    if (h.kind === 'closed') {
      out.state = 'closed';
      out.phase = 'holiday';
      out.label = 'Closed — ' + h.name;
      return out;
    }
    if (h.kind === 'early_halt') {
      if (mins >= h.haltMins && mins < h.reopenMins) {
        out.state = 'closed';
        out.phase = 'holiday';
        out.label = 'Closed — ' + h.name + ' halt until ' + clockLabel(h.reopenMins);
        out.holidayNote = h.note;
        return out;
      }
      /* Open, but not regular hours: the cash equity market is closed on this holiday. */
      out.state = 'open';
      out.phase = 'globex';
      out.label = 'Open — Globex (holiday hours)';
      out.holidayNote = h.note;
      return out;
    }
    if (h.kind === 'early_close') {
      if (mins >= h.closeMins) {
        out.state = 'closed';
        out.phase = 'holiday';
        out.label = 'Closed — ' + h.name + ' (no evening session)';
        out.holidayNote = h.note;
        return out;
      }
      if (h.allDayHoliday) {
        /* Shortened holiday session: do not label this as a regular cash-equity day. */
        out.state = 'open';
        out.phase = 'globex';
        out.label = 'Open — holiday hours (early close at ' + clockLabel(h.closeMins) + ')';
        out.holidayNote = h.note;
        return out;
      }
      return null; /* before a regular-close holiday eve, use regular weekday hours */
    }
    return null;
  }

  function sessionStatus(date) {
    var p = etParts(date);
    var d = p.weekday;
    var mins = p.mins;
    var OPEN = 18 * 60;
    var MAINT = 17 * 60;
    var MAINT_END = 18 * 60;
    var FRI_CLOSE = 17 * 60;
    var RTH0 = 9 * 60 + 30;
    var RTH1 = 16 * 60;

    var h = holidayOn(p);
    if (h) {
      var hol = holidayStatus(h, p);
      if (hol) return hol;
    }

    if (d === 6) {
      return { state: 'closed', phase: 'weekend', label: 'Closed for the weekend', rth: false };
    }
    if (d === 0 && mins < OPEN) {
      return { state: 'closed', phase: 'weekend', label: 'Closed for the weekend', rth: false };
    }
    if (d === 5 && mins >= FRI_CLOSE) {
      return { state: 'closed', phase: 'weekend', label: 'Closed for the weekend', rth: false };
    }
    if (d >= 1 && d <= 4 && mins >= MAINT && mins < MAINT_END) {
      return { state: 'closed', phase: 'maintenance', label: 'Closed for the daily maintenance halt', rth: false };
    }
    if (d >= 1 && d <= 5 && mins >= RTH0 && mins < RTH1) {
      return { state: 'open', phase: 'rth', label: 'Open — regular hours (cash equity session)', rth: true };
    }
    return { state: 'open', phase: 'globex', label: 'Open — Globex (outside regular hours)', rth: false };
  }

  function remaining(from, to) {
    var ms = to.getTime() - from.getTime();
    if (ms <= 0) return { past: true, ms: ms, days: 0, hours: 0, minutes: 0, seconds: 0 };
    var s = Math.floor(ms / 1000);
    var days = Math.floor(s / 86400);
    s -= days * 86400;
    var hours = Math.floor(s / 3600);
    s -= hours * 3600;
    var minutes = Math.floor(s / 60);
    var seconds = s - minutes * 60;
    return { past: false, ms: ms, days: days, hours: hours, minutes: minutes, seconds: seconds };
  }

  function upcoming(events, now) {
    var list = (events || []).filter(function (e) {
      return new Date(e.datetime).getTime() > now.getTime();
    });
    list.sort(function (a, b) {
      return new Date(a.datetime).getTime() - new Date(b.datetime).getTime();
    });
    return list;
  }

  function formatET(date, opts) {
    return new Intl.DateTimeFormat('en-US', Object.assign({
      timeZone: TZ,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
      hour12: true
    }, opts || {})).format(date);
  }

  function formatLocal(date, opts) {
    return new Intl.DateTimeFormat('en-US', Object.assign({
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
      hour12: true
    }, opts || {})).format(date);
  }

  /* Next occurrence of a weekday (0=Sun) at hour:minute ET, on or after `from`. */
  function nextEtClock(from, weekday, hour, minute) {
    var cur = new Date(from.getTime());
    for (var i = 0; i < 10 * 24 * 60; i++) {
      var p = etParts(cur);
      if (p.weekday === weekday && p.hour === hour && p.minute === minute && p.second === 0) {
        return new Date(cur.getTime());
      }
      cur = new Date(cur.getTime() + 1000);
      /* Jump toward the target once we can. */
      if (i === 0) break;
    }
    /* Faster: walk day by day using a guessed UTC instant, then refine. */
    return nextEtClockFast(from, weekday, hour, minute);
  }

  function nextEtClockFast(from, weekday, hour, minute) {
    /* Search in 1-minute steps for up to 8 days. */
    var cur = new Date(from.getTime());
    cur.setUTCSeconds(0, 0);
    for (var i = 0; i < 8 * 24 * 60 + 5; i++) {
      var p = etParts(cur);
      if (p.weekday === weekday && p.hour === hour && p.minute === minute) {
        return new Date(cur.getTime());
      }
      /* If today is the weekday and we are already past the clock, skip ahead. */
      cur = new Date(cur.getTime() + 60 * 1000);
    }
    return null;
  }


  /* The next hour:minute ET (minute 0 or 30) on one of `days` (0 = Sun) that isn't a full closure, after `from` (Nov 23 2026:
     the regular-hours, settlement and halt rows used to ask for Monday every time). ET's UTC offset is whole hours, so the
     half hours line up in both. */
  function nextEtTradingClock(from, hour, minute, days) {
    var cur = Math.ceil((from.getTime() + 1) / 1800000) * 1800000;
    for (var i = 0; i < 12 * 48; i++, cur += 1800000) {
      var p = etParts(new Date(cur));
      if (p.hour !== hour || p.minute !== minute || days.indexOf(p.weekday) < 0) continue;
      var h = holidayOn(p);
      if (h && h.kind === 'closed') continue;
      return new Date(cur);
    }
    return null;
  }

  function tier1Firms(event) {
    var list = event && event.tier1_by;
    if (!list || !list.length) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i]) out.push(String(list[i]));
    }
    return out;
  }

  function isTier1(event) {
    return tier1Firms(event).length > 0;
  }

  function tier1Label(firms) {
    if (!firms || !firms.length) return '';
    return 'Tier 1 · ' + firms.join(', ');
  }

  var api = {
    TZ: TZ,
    etParts: etParts,
    HOLIDAYS: HOLIDAYS,
    HOLIDAY_SOURCE: HOLIDAY_SOURCE,
    holidayOn: holidayOn,
    sessionStatus: sessionStatus,
    remaining: remaining,
    upcoming: upcoming,
    formatET: formatET,
    formatLocal: formatLocal,
    nextEtClock: nextEtClockFast,
    nextEtTradingClock: nextEtTradingClock,
    tier1Firms: tier1Firms,
    isTier1: isTier1,
    tier1Label: tier1Label
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.B2BDash = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
