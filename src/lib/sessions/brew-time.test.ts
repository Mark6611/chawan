import { describe, expect, it } from 'vitest';
import { brewTimeFromInput, isoToLocal, latestLocal } from './brew-time';

const NOW = new Date('2026-11-27T18:00:00.000Z');

describe('brewTimeFromInput', () => {
	it('reads a past time as it was entered', () => {
		const past = isoToLocal('2026-11-20T07:15:00.000Z');
		expect(brewTimeFromInput(past, NOW)).toBe('2026-11-20T07:15:00.000Z');
	});

	it('brings a time still to come back to now', () => {
		expect(brewTimeFromInput(isoToLocal('2027-06-01T07:15:00.000Z'), NOW)).toBe(NOW.toISOString());
		expect(brewTimeFromInput(isoToLocal('2026-11-27T18:01:00.000Z'), NOW)).toBe(NOW.toISOString());
	});

	it('keeps the present moment', () => {
		expect(brewTimeFromInput(isoToLocal(NOW.toISOString()), NOW)).toBe(NOW.toISOString());
	});

	it('gives nothing for a cleared or unreadable field', () => {
		// The old localToIso called toISOString() on an invalid date and threw.
		expect(brewTimeFromInput('', NOW)).toBeNull();
		expect(brewTimeFromInput('not a date', NOW)).toBeNull();
	});
});

describe('isoToLocal / latestLocal', () => {
	it('round-trips through the field, to the minute', () => {
		const iso = '2026-03-09T04:05:00.000Z';
		expect(new Date(isoToLocal(iso)).toISOString()).toBe(iso);
	});

	it('has the shape a datetime-local field accepts', () => {
		expect(latestLocal(NOW)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
	});
});
