# Design: mvp-forager

- `look-*.jpg`: unretouched frames from the look-dev scene (`npm run dev`, then `/?view=hero|side|face|game|low`).
- `screens.html#<id>` and `screen-<id>.jpg`: every screen of §6 over those frames.

Measured on the M4 Pro at 2560×1440, High: median 13.5 ms per frame, 95% under 15.9 ms, with a rare hitch of several
hundred ms still to be explained. Nestmates, falling dust, dusk light and scent vision are not in the look-dev scene yet.
