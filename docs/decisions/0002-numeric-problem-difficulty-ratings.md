# ADR 0002: Numeric Problem Difficulty Ratings in the Frontend

## Status
Accepted

## Context
The frontend previously rendered and filtered problem difficulty on a coarse `1..=5` star scale, limiting problem discovery and user profile analytics compared to competitive programming rating scales.

## Decision
1. Adopt numeric difficulty ratings (`0..=4000`, default `800`) aligned with `tyyoj-shared/src/difficulty.rs` across problem directory listings, problem details, problem editors, and user profiles.
2. Render the 7 canonical color-coded difficulty tiers (`<1200` Newbie/Gray, `1200–1399` Pupil/Green, `1400–1599` Specialist/Cyan, `1600–1899` Expert/Blue, `1900–2099` Candidate Master/Violet, `2100–2399` Master/Orange, `2400+` Grandmaster/Red) with Light/Dark contrast parity and 100% `vi`/`en` translation parity.
3. Integrate `min_rating`, `max_rating`, and `sort=rating_asc|rating_desc` query controls on `GET /api/v2/problems` and display 8-bracket `rating_brackets` (`<1000`, `1000-1199`, `1200-1399`, `1400-1599`, `1600-1899`, `1900-2099`, `2100-2399`, `2400+`) from `GET /api/v2/user/:username`.

## Consequences
- Users can filter and sort problems precisely by rating range and inspect solved-problem distribution across 8 rating brackets on profile pages.
- Legacy `1..=5` star API inputs continue to map cleanly on the backend (`800, 1200, 1600, 2000, 2400`) without breaking existing links or tooling.
