import { expect, it } from 'vitest';
import { daylight } from './daylight';
it('falls evenly from afternoon to dusk', () => {
  expect(daylight(0)).toMatchObject({ elevation: 35, kelvin: 5200 }); expect(daylight(300)).toMatchObject({ elevation: 19, kelvin: 3900 }); expect(daylight(600)).toMatchObject({ elevation: 3, kelvin: 2600 });
  for (let s = 1; s <= 600; s++) { expect(daylight(s).elevation).toBeLessThan(daylight(s - 1).elevation); expect(daylight(s).kelvin).toBeLessThan(daylight(s - 1).kelvin); }
  expect(daylight(900).elevation).toBe(3); expect(daylight(-1).elevation).toBe(35);
});
