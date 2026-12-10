# Orchestrator notes for the fix pass

Collected while integrating. Each item: what, where, why.

1. **Locked-movement requirements shown at minute 0.** Fresh game, Voices panel: "II The Earth / Own a bronze bell / Earn 1.00 × 10¹⁷ in one run — 4 %". Spoils the reveal and the log-scale 4 % at 14 resonance reads as broken. Show the Rest checklist only once it is near (e.g. the bell has been revealed, or ringOut feature unlocked), keep the one-line movement teaser before that. (`src/ui/voices/VoicesPanel.svelte`)
2. **Engine (from UI lead):** `getMods`, `MILESTONE_MULT`, `REST`, `MOVEMENT_MULT` not exported, so the UI hardcodes ×3 and ×10/3. `voiceView.isNew` stays true after automatic purchases; debug jumps keep unseen keys.
3. **Plate (from UI lead):** `plate.bow(level)` without coordinates puts the contact on the right edge (UI always passes coords now).
4. **Audio (from UI lead):** `strike()` has no pitch argument; the milestone strike "an octave up" (§13.7) plays at the normal pitch. `note(ratio, {kind:'bell'})` now exists and could serve.
5. **Panels:** overtones inspector prints "1 moreovertone" (missing space).
6. Shell: §6.3 rows-close-after-ring-out not done (engine keeps revealed voices listed); milestone rate roll not done.
