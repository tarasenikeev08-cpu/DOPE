import { mixColor } from '../mixColor';

describe('mixColor', () => {
  it('starts on one colour and ends on the other, exactly', () => {
    expect(mixColor('#B4B4BD', '#D946EF', 0)).toBe('#B4B4BD');
    expect(mixColor('#B4B4BD', '#D946EF', 1)).toBe('#D946EF');
  });

  it('keeps every channel two digits', () => {
    expect(mixColor('#000000', '#0A0A0A', 0.5)).toBe('#050505');
  });
});
