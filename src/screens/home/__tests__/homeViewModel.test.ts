import {
  deriveHomeViewModel,
  formatDateLabel,
  formatDuration,
  formatTimeOfDay,
  type HomeDataInput,
} from '../homeViewModel';
import {
  MOCK_BLOCK_ATTEMPTS,
  MOCK_FOCUS_TODAY,
  MOCK_LATEST_JOURNAL,
  MOCK_NOW_MINUTE,
  MOCK_ROUTINE_BLOCKS,
  MOCK_ROUTINE_COMPLETIONS,
  MOCK_SCORE_SERIES,
  MOCK_TODAY,
} from '../homeMockData';

const baseInput: HomeDataInput = {
  today: MOCK_TODAY,
  nowMinute: MOCK_NOW_MINUTE,
  scoreSeries: MOCK_SCORE_SERIES,
  blocks: MOCK_ROUTINE_BLOCKS,
  completions: MOCK_ROUTINE_COMPLETIONS,
  attempts: MOCK_BLOCK_ATTEMPTS,
  focusToday: MOCK_FOCUS_TODAY,
  journalToday: MOCK_LATEST_JOURNAL,
};

describe('formatters', () => {
  it('formats a local date as a calm, unambiguous label', () => {
    expect(formatDateLabel('2026-06-15')).toBe('Monday 15 June');
    expect(formatDateLabel('2026-01-01')).toBe('Thursday 1 January');
  });

  it('formats minute-of-day in 24h, wrapping 1440 to midnight', () => {
    expect(formatTimeOfDay(0)).toBe('00:00');
    expect(formatTimeOfDay(600)).toBe('10:00');
    expect(formatTimeOfDay(21 * 60 + 40)).toBe('21:40');
    // endMinute may legitimately be 1440 (midnight) — must not render "24:00".
    expect(formatTimeOfDay(1440)).toBe('00:00');
  });

  it('formats durations compactly', () => {
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(48)).toBe('48 min');
    expect(formatDuration(60)).toBe('1h');
    expect(formatDuration(95)).toBe('1h 35m');
  });
});

describe('focus score', () => {
  it('reads today‘s score and the delta against yesterday', () => {
    const { focus } = deriveHomeViewModel(baseInput);
    expect(focus.score).toBe(74);
    expect(focus.trend).toEqual({
      direction: 'up',
      delta: 4, // 74 today vs 70 yesterday
      comparisonLabel: 'vs yesterday',
    });
  });

  it('marks exactly one sparkline point as current, in date order', () => {
    const { focus } = deriveHomeViewModel(baseInput);
    expect(focus.sparkline).toHaveLength(14);
    expect(focus.sparkline.filter(p => p.isCurrent)).toHaveLength(1);
    expect(focus.sparkline[13]).toMatchObject({
      localDate: MOCK_TODAY,
      isCurrent: true,
    });
    const dates = focus.sparkline.map(p => p.localDate);
    expect([...dates].sort()).toEqual(dates);
    expect(focus.rangeLabel).toBe('Last 14 days');
  });

  it('handles a day with no score yet', () => {
    const { focus } = deriveHomeViewModel({
      ...baseInput,
      scoreSeries: MOCK_SCORE_SERIES.filter(r => r.localDate !== MOCK_TODAY),
    });
    expect(focus.score).toBeNull();
    expect(focus.trend).toBeNull();
  });

  it('reports a downward trend as down', () => {
    const { focus } = deriveHomeViewModel({
      ...baseInput,
      scoreSeries: [
        { localDate: '2026-06-14', score: 80, breakdown: {}, computedAtMs: 0 },
        { localDate: MOCK_TODAY, score: 71, breakdown: {}, computedAtMs: 0 },
      ],
    });
    expect(focus.trend).toMatchObject({ direction: 'down', delta: 9 });
  });
});

describe('block status', () => {
  it('reports the open window and what is next', () => {
    // 11:12, inside Deep work (10:00–12:00).
    const { block } = deriveHomeViewModel(baseInput);
    expect(block.isActive).toBe(true);
    expect(block.currentLabel).toBe('Deep work');
    expect(block.minutesRemaining).toBe(48);
    expect(block.nextLabel).toBe('Deep work');
    expect(block.nextTimeLabel).toBe('14:00');
    expect(block.attemptsToday).toBe(3);
  });

  it('reports idle between windows', () => {
    // 09:30, after the morning window and before deep work.
    const { block } = deriveHomeViewModel({
      ...baseInput,
      nowMinute: 9 * 60 + 30,
    });
    expect(block.isActive).toBe(false);
    expect(block.currentLabel).toBeNull();
    expect(block.minutesRemaining).toBeNull();
    expect(block.nextLabel).toBe('Deep work');
    expect(block.nextTimeLabel).toBe('10:00');
  });

  it('has no next window after the last one ends', () => {
    const { block } = deriveHomeViewModel({
      ...baseInput,
      nowMinute: 23 * 60 + 30,
    });
    expect(block.isActive).toBe(false);
    expect(block.nextLabel).toBeNull();
  });

  it('defaults the attempt count to zero when the day has no row', () => {
    const { block } = deriveHomeViewModel({ ...baseInput, attempts: null });
    expect(block.attemptsToday).toBe(0);
  });
});

describe('routine progress', () => {
  it('counts completed blocks and states the in-progress one', () => {
    const { routine } = deriveHomeViewModel(baseInput);
    expect(routine.total).toBe(4);
    expect(routine.done).toBe(1);
    expect(routine.segments.map(s => s.status)).toEqual([
      'done', // morning window held
      'active', // deep work, happening now
      'pending',
      'pending',
    ]);
    expect(routine.upNextLabel).toBe('Deep work · 10:00');
  });

  it('reports completion when every block is recorded done', () => {
    const { routine } = deriveHomeViewModel({
      ...baseInput,
      completions: MOCK_ROUTINE_BLOCKS.map(block => ({
        localDate: MOCK_TODAY,
        blockId: block.id,
        status: 'done' as const,
        completedAtMs: 0,
        updatedAtMs: 0,
      })),
    });
    expect(routine.done).toBe(4);
    expect(routine.upNextLabel).toBeNull();
  });

  it('surfaces skipped and missed without counting them as done', () => {
    const { routine } = deriveHomeViewModel({
      ...baseInput,
      completions: [
        {
          localDate: MOCK_TODAY,
          blockId: 'rb_morning',
          status: 'missed',
          completedAtMs: null,
          updatedAtMs: 0,
        },
      ],
    });
    expect(routine.done).toBe(0);
    expect(routine.segments[0].status).toBe('missed');
  });
});

describe('quick entries', () => {
  it('invites a check-in when today has no journal entry', () => {
    const { quick } = deriveHomeViewModel(baseInput);
    expect(quick.journalDone).toBe(false);
    expect(quick.journalCaption).toBe('Not checked in');
    expect(quick.soundwavesCaption).toBe('50 min today');
  });

  it('acknowledges a completed check-in', () => {
    const { quick } = deriveHomeViewModel({
      ...baseInput,
      journalToday: {
        localDate: MOCK_TODAY,
        mood: 4,
        focusRating: 4,
        urgeIntensity: 1,
        triggers: [],
        note: null,
        recordedAtMs: 0,
        timeZone: 'UTC',
        utcOffsetMinutes: 0,
        updatedAtMs: 0,
      },
    });
    expect(quick.journalDone).toBe(true);
    expect(quick.journalCaption).toBe('Checked in');
  });

  it('handles a day with no listening time', () => {
    const { quick } = deriveHomeViewModel({ ...baseInput, focusToday: null });
    expect(quick.soundwavesCaption).toBe('Nothing played yet');
  });
});
