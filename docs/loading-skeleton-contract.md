# Stable loading states for CRM screens

A skeleton is static decoration for an actual pending first load. It is not
a spinner over a screen, never a fake zero, and not a replacement for a
backend error, empty results or an access denial.

1. Mount the real screen structure immediately: the title, navigation,
   tabs, controls and responsive card/table/list footprints at their final
   positions. Stay within ordinary CSS layout; reserve expected lines and
   rows, not a viewport-sized overlay or a fixed-height content cutout.
   Long resolved text must still wrap or use the existing accessible list.
2. Render data as soon as its authorized response arrives. Start one
   mount/scope-specific **140ms decoration** gate, not a data gate. Paint a
   neutral static skeleton only for still-pending slots at that point.
   If all responses are fast there is no bar to flash; never impose a
   minimum display duration or hide usable loaded siblings.
3. For an explicit refresh use the screen's existing loading protocol. For
   background refresh of the same view/account/role, keep its existing good
   data and focus instead of resetting rows to a skeleton. Do not retain a
   snapshot across token, active role, route, selected record or filter
   scope unless the existing data model demonstrably authorizes it.
4. Skeleton decor has no pointer targets, duplicate live role or shimmer.
   Real pending status can stay in a single existing announcement region;
   a paused KPI value retains the accessible pending text. Preserve usable
   keyboard controls and focus. A resolved failure shows the existing error
   or retry, an empty authorized result shows the existing empty copy, an
   affected role has no new links or access, and cancel/leave cancels the
   decoration timer and rejects stale updates.
5. Measure movement, not the timestamp when it looks busy: against exact
   current app source on the same fixtures, compare 320/390/desktop,
   immediate/slower responses, repeated interaction and Chromium shifts;
   exercise real click paths, long strings, errors/retries, rapid changes,
   roles and reduced motion. A good result must not remove data/features or
   move important warnings out of sight just to improve the number.

Executive Summary keeps its current warning placement and alert contents.
Its card geometry and per-KPI loading treatment are the first example. The
separate alert-block growth on late responses is not a skeleton problem and
is deliberately outside this change. Do not copy its per-value UI blindly
into the Messenger thread or a native NocoBase table: test those entry points
and reuse their row/message geometry and focus behavior instead.
