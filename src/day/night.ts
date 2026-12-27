// In minutes after midnight.
export interface Night {
    from: number;
    to: number;
}

// Two times such as "22:00 7:00". Null means no bedtime.
export function parseNight(text: string): Night | null {
    const times = text.match(/^(\d{1,2}):(\d{2}) (\d{1,2}):(\d{2})$/);
    if (!times)
        return null;
    const [h1, m1, h2, m2] = times.slice(1).map(Number);
    return {from: h1 * 60 + m1, to: h2 * 60 + m2};
}

// Most nights go past midnight, so they start later than they end.
export function isDuring(night: Night | null, now: Date): boolean {
    if (!night)
        return false;
    const minute = now.getHours() * 60 + now.getMinutes();
    const {from, to} = night;
    return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}
