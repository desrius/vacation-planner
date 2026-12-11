# Urlaubsplaner Product Plan

This document turns the current product analysis into a sequenced roadmap. Work items should be
implemented one after another and validated independently. Features can be moved between phases,
but foundational sharing work should not start before the privacy and permission model is defined.

## Product direction

The app currently solves one problem well: privately planning leave and tracking the remaining
vacation and overtime balance. The next product step is:

> Plan time off efficiently, add useful context to important dates, and coordinate availability
> with the people who matter.

The product should remain simple for individual users. Family and sharing features should be
optional and should not make the personal calendar harder to use.

## Guiding principles

- Preserve a fast, mobile-first booking flow.
- Make an individual feature useful before requiring group collaboration.
- Keep balances, notes, and sharing visibility explicit.
- Prefer reversible actions, previews, and undo for bulk changes.
- Never expose private notes or balances through a calendar share without an explicit choice.
- Support German-first terminology, while keeping the data model ready for broader regions and
  languages.
- Keep a shared or exported calendar understandable without access to the rest of the application.

## Proposed sequence

### Phase 1: Enrich individual planning

#### 1.1 Add notes to booked days

**Goal:** Let a date hold useful context instead of only a booking type and duration.

- [x] Add an optional title and note to each day.
- [x] Allow editing notes from the existing day details sheet.
- [x] Mark days with notes in calendar views without overcrowding compact views.
- [x] Allow notes on unbooked days for preparation and reminders.
- [x] Persist notes automatically with the existing plan.
- [x] Make clear whether a note is private or shareable.

**Acceptance criteria**

- A user can add, edit, and remove a note for a specific date.
- Notes survive reloads and year switching.
- Notes are visible in month view and the mobile booked-days view.
- Existing plans without notes continue to work.
- Notes are not included in exports or shares until sharing visibility is explicitly supported.

#### 1.2 Add multi-day range booking

**Goal:** Match how people naturally plan vacation periods.

- [ ] Let the user select a start and end date.
- [ ] Show which dates in the range are weekends or holidays.
- [ ] Preview the number of vacation days and overtime hours before saving.
- [ ] Skip non-bookable dates by default.
- [ ] Allow the chosen booking type and duration to apply to the range.
- [ ] Support undo after a range is created.

**Acceptance criteria**

- A range can be created without editing every day separately.
- The preview matches the dates actually persisted.
- Weekends and holidays are not counted by default.
- A bulk booking can be undone as one action.
- Overwriting existing entries requires explicit confirmation.

#### 1.3 Add booking statuses

**Goal:** Distinguish ideas from confirmed time off.

Suggested statuses:

- Idea
- Requested
- Approved
- Booked
- Cancelled

- [ ] Add a status to each booking.
- [ ] Define which statuses consume the current balance.
- [ ] Use distinct, accessible visual treatments and labels.
- [ ] Allow filtering the booked-days view by status.
- [ ] Migrate existing bookings to a sensible default, such as `booked`.

**Acceptance criteria**

- Every booking has a visible status.
- Remaining balances follow one documented counting rule.
- Status can be changed without deleting booking details.
- Existing bookings remain visible and correctly counted after migration.

#### 1.4 Improve undo and editing

**Goal:** Make quick calendar interactions feel safe.

- [ ] Add a persistent undo action after adding, changing, or deleting a booking.
- [ ] Allow direct access to day details by click on desktop.
- [ ] Preserve quick tap-to-book on mobile.
- [ ] Keep long press as an optional shortcut rather than the only details interaction.
- [ ] Add clear destructive-action confirmations for reset and bulk overwrite.

#### 1.5 Improve balance feedback

**Goal:** Explain the balance rather than only displaying a remaining number.

- [ ] Show used and available totals together.
- [ ] Warn before a booking would overdraw vacation or overtime.
- [ ] Explain how tentative and approved bookings affect totals.
- [ ] Add a detailed balance breakdown by booking status.

### Phase 2: Export and basic sharing

#### 2.1 Export booked dates as calendar files

**Goal:** Let users use their vacation plan in existing calendar applications.

- [ ] Export an `.ics` file for a selected year or custom date range.
- [ ] Support Google Calendar, Apple Calendar, and Outlook-compatible output.
- [ ] Choose whether cancelled or tentative bookings are included.
- [ ] Include booking titles and useful status information.
- [ ] Exclude private notes by default.
- [ ] Add a clear success state and export summary.

**Acceptance criteria**

- The exported file imports into standard calendar clients.
- No weekends, holidays, or unselected years appear unless booked deliberately.
- Private notes and balances are not exported accidentally.
- Events use stable identifiers so repeated imports can update existing events.

#### 2.2 Add a read-only share link

**Goal:** Share a lightweight view without requiring recipients to create an account.

- [ ] Generate a revocable, unguessable share token.
- [ ] Support an optional expiration date.
- [ ] Allow sharing one year or a custom period.
- [ ] Choose between showing dates only or dates with selected notes.
- [ ] Never expose vacation balances, overtime balances, account details, or private notes.
- [ ] Provide a share-management screen listing active links.
- [ ] Show a clear read-only public view.

**Acceptance criteria**

- A recipient can view a shared calendar without logging in.
- Revoking a link immediately prevents further access.
- Expired links show an appropriate unavailable state.
- The share view does not expose data outside the configured scope.

#### 2.3 Subscribe to a shared calendar

**Goal:** Keep a family member's calendar updated without repeated downloads.

- [ ] Generate an authenticated calendar subscription URL.
- [ ] Refresh shared events when plans change.
- [ ] Keep the subscription revocable.
- [ ] Use the same privacy filtering as read-only sharing.
- [ ] Document that calendar applications may cache updates.

### Phase 3: Coordinate with family

#### 3.1 Create family or group calendars

**Goal:** Allow a small group to coordinate availability.

- [ ] Create a family or group with a name.
- [ ] Invite members by email or invitation link.
- [ ] Define member, administrator, and owner permissions.
- [ ] Allow members to leave a group.
- [ ] Allow owners to revoke invitations and remove members.
- [ ] Keep a user's personal calendar private unless explicitly connected.

**Acceptance criteria**

- Invitations cannot be reused after revocation or expiry.
- Only authorized members can view group information.
- A user can remove their own membership.
- Joining a group does not automatically publish private notes or balances.

#### 3.2 Add a shared availability overlay

**Goal:** Answer “when can everyone be away?” at a glance.

- [ ] Overlay group members' availability in a separate shared view.
- [ ] Show per-member names or selected colors.
- [ ] Display confirmed and tentative dates differently.
- [ ] Highlight dates when every selected member is free.
- [ ] Highlight partial overlaps and conflicts.
- [ ] Filter by member, status, and date range.

**Acceptance criteria**

- A user can see multiple calendars without changing the personal plan.
- Private notes remain hidden unless explicitly shareable.
- Changing a personal booking updates the shared overlay.
- The overlay is understandable on both desktop and mobile.

#### 3.3 Add shared trip or period planning

**Goal:** Coordinate a proposed vacation before making it final.

- [ ] Create a proposed group trip or shared period.
- [ ] Attach dates, title, and optional group-visible note.
- [ ] Let members indicate availability or lack of availability.
- [ ] Convert an accepted proposal into a personal booking.
- [ ] Keep proposal status separate from each member's booking status.

### Phase 4: Calendar intelligence

#### 4.1 Recommend bridge days

**Goal:** Help users get the longest time off for the fewest leave days.

- [ ] Identify weekends and public holidays.
- [ ] Find adjacent workdays that extend a break.
- [ ] Rank suggestions by vacation days required and total days off.
- [ ] Respect remaining balances and already-booked dates.
- [ ] Let users preview and apply a suggestion as a range.

**Acceptance criteria**

- Every recommendation shows its total duration and leave cost.
- Recommendations never modify the calendar without confirmation.
- Suggestions change when the user changes region or available balances.

#### 4.2 Find the best family periods

**Goal:** Recommend dates that fit multiple calendars and school schedules.

- [ ] Intersect selected members' available periods.
- [ ] Prefer dates during applicable school vacations.
- [ ] Rank by overlap, required leave, and number of conflicts.
- [ ] Support a minimum and maximum trip length.
- [ ] Explain why a recommendation fits or does not fit.

#### 4.3 Add leave reminders

**Goal:** Prevent available leave from expiring unnoticed.

- [ ] Configure carry-over deadlines.
- [ ] Warn when unused leave approaches expiry.
- [ ] Suggest dates near an expiry deadline.
- [ ] Support optional email or in-app reminders.
- [ ] Include explicit notification preferences and unsubscribe controls.

### Phase 5: Flexible work and calendar rules

#### 5.1 Expand supported regions and years

- [ ] Remove the fixed 2027–2030 limit.
- [ ] Support current and future years.
- [ ] Add all German federal states.
- [ ] Add a “Today” shortcut.
- [ ] Make holiday and school-vacation data updateable without a frontend release.
- [ ] Show the source and last-update date for regional calendar data.

#### 5.2 Support flexible work schedules

- [ ] Configure which weekdays are workdays.
- [ ] Support different hours for different weekdays.
- [ ] Support half days based on the selected day's normal hours.
- [ ] Recalculate suggestions and totals using the work schedule.
- [ ] Preserve the simple fixed-hours setup as the default.

#### 5.3 Support more absence categories

- [ ] Add configurable categories such as sick leave, unpaid leave, parental leave, or training.
- [ ] Decide which categories reduce vacation or overtime balances.
- [ ] Use accessible category colors and text labels.
- [ ] Allow category filtering and calendar export.

### Phase 6: Product maturity

#### 6.1 Add user data controls

- [ ] Export all personal plan data.
- [ ] Import a previously exported plan with validation and preview.
- [ ] Add account deletion.
- [ ] Add explicit shared-link and group-data cleanup on account deletion.
- [ ] Provide a concise privacy explanation in the product.

#### 6.2 Add onboarding and education

- [ ] Explain the booking controls during the first visit.
- [ ] Add an empty-state action such as “Book your first day.”
- [ ] Teach users where balances, details, and sharing controls live.
- [ ] Allow onboarding hints to be dismissed.

#### 6.3 Add notifications and cross-device reliability

- [ ] Warn clearly if saving fails and retain unsaved changes for retry.
- [ ] Detect stale plans when the same account is edited in multiple tabs.
- [ ] Add save-conflict resolution without silently replacing newer data.
- [ ] Optionally notify group members about relevant shared changes.

## Recommended first milestone

Implement the following as the first focused milestone:

1. Day notes
2. Direct day-details access
3. Multi-day range booking
4. Undo
5. `.ics` export

This adds value to the existing personal planner before introducing account membership, permissions,
public tokens, or collaborative state.

## Data model direction

The current plan is stored as one JSON document per user and year. That can remain for Phases 1 and
early Phase 2 if it is extended carefully.

Before group calendars, consider extracting important entities into normalized tables:

- Plans or calendars
- Calendar members and roles
- Day entries/bookings
- Notes and visibility settings
- Share links
- Group invitations
- Group proposals
- Calendar subscriptions

This change should be planned as a migration rather than mixed into the first implementation of
notes or range booking.

## Privacy and permission questions to settle before sharing

- Is a family member allowed to view exact booking statuses?
- Which fields are shareable independently: dates, type, duration, status, title, and note?
- Are vacation and overtime balances ever visible to group members?
- Can a group administrator see member balances?
- Should invitations reveal an existing user's name or email?
- Should shared calendars require an account or allow anonymous read-only access?
- How are revoked links handled by previously issued `.ics` subscriptions?

## Validation approach

For each work item:

- Add focused tests for the behavior introduced.
- Cover legacy or missing data where persistence is changed.
- Check mobile and desktop calendar interactions.
- Verify accessibility labels and non-color-only status communication.
- Run the existing type-check and build commands:

```bash
pnpm typecheck
pnpm build
```
