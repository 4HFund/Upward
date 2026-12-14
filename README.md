# The Foundery Upward Scheduler

2026–27 parent practice directory and approved-coach gym reservations.

## Launch checklist

- GitHub Pages deploys from `main` / root: https://4hfund.github.io/Upward/
- Parent schedules are independent of Firebase. All 276 practices (18 basketball teams and 5 cheer teams, 12 dates each) matched the December 2, 2026 source schedules. Holiday dates are included as published; verify holiday changes with the coordinator.
- Official game matchups and times remain pending; games begin January 9, 2027.
- Firebase web configuration is already in `firebase-config.js`. Enable Email/Password authentication and ensure the GitHub Pages domain is authorized.
- **Publish the entire updated `firestore.rules` file in Firebase Console → Firestore Database → Rules.** This retains the private Gators team rules. Coach booking stays disabled until a live server read of the scheduler launch status path succeeds; no status document needs to be created.
- In Firestore, add each approved coach's Authentication UID as the document ID in `coaches/{uid}` with Boolean `active: true`; administrators use `admins/{uid}` with Boolean `active: true`. Do not use the email address as the document ID.
- Test a signed-out parent, an unapproved account, an approved coach and an administrator. Verify reserve, conflicting reserve, cancellation, recurring hold, sign out and offline behavior. Use a future confirmed open hour and remove test reservations afterward.

## Confirmed availability

The scheduler retains the existing conservative shared-slot policy: Monday 5–6 PM, Wednesday 6–7 PM and 7–8 PM, and Saturday 9 AM–9 PM on December 12, 19, 26 and January 2. Other times are unavailable unless the coordinator verifies and updates both the client and security rules. Saturdays from January 9 are reserved for games. One reservation covers the shared gym hour, not a separately reservable Gym 1 or Gym 2. Published practices have their assigned gym locations. All times are Eastern.

Coach-only booking records and recurring holds are protected by Firestore rules. The website does not display unverified hours as open, and requests are checked against the season's confirmed dates, past times, existing reservations and active weekly holds. Actual occupancy is not independently detected.

## Data and changes

Do not add real child names, family contact information or private team content to the public parent directory. Update `practiceRows` and dates only from an approved schedule. Review and test the Firebase rules before publishing.

## Self-service coach registration

Share https://4hfund.github.io/Upward/?register=1 with coaches. They create an Email/Password account, verify their email, sign in and submit their name and team. Firestore allows only an inactive, unreviewed request for their own verified UID; they cannot approve themselves. Existing coach documents still work. The administrator signs in and opens Manage coaches to approve, decline, disable or re-enable requests. No Firebase UID copying is required for new coaches after the initial admin bootstrap. Disabling a coach does not delete their account, cancel existing reservations, or change private Gators membership. Publish the complete latest Firestore rules before testing self-registration. Check that the Firebase Authentication email template and authorized domain are configured for verification and reset emails.

Test with a separate coach account: register, verify, submit request, check no reservation access before approval, approve from the admin account, sign in as coach, test booking, then disable and verify access is removed. Test that signed-out users and non-admins cannot list coaches or change their roles.

The calendar shows verified daily open-hour counts, supports date jumps and open-time filtering, and provides a personal upcoming reservations list. The v3 scheduler status rule gates Saturday bookings until the newest full rules are published. Administrators can block a single slot or create a recurring hold with a reason.

## Wedding closure and makeup availability

December 30 and 31 are closed; the seven affected team practices are marked reschedule required. Makeup dates are January 2 (9 AM–9 PM) and January 3 (noon–5 PM, provisional interpretation of afternoon; confirm with coordinator). No replacement team time is assigned automatically. Existing bookings on closure dates must be reviewed and canceled/rebooked by their owners or an administrator. Sunday makeup holds are single-date only. Publish the v4 Firestore rules before enabling the revised availability.

## Simplified interface

The page prioritizes Find my team and Book gym time. Parents search immediately, with optional sport/grade filters; coaches see a sign-in screen before the calendar and available hours first. Additional dates, daily practice details and technical connection information are in expandable sections. Existing scheduling and Firestore rules are unchanged.

## Upward Central family experience

Home, Schedule, Teams and More are the fixed bottom navigation destinations. Families choose one or more teams, stored locally for the 2026–27 season; no account or child information is needed. Home shows next practices and known schedule notices; Schedule combines future practices in date order and can export an ICS file (not a live subscription). Wedding-closure dates are excluded from the calendar export and shown as reschedule required in the list. Game details remain pending until official schedules are supplied. Coach booking and admin tools remain under More, with existing Firestore permissions unchanged.

## Official basketball games

Imported from the December 14, 2026 Basketball Game Schedule PDF: 72 games, 8 Saturdays (January 9–February 27, 2027), 18 teams, 9 games each day. See games.js for the source data. Home and away designations, division, location and start times match the PDF. Games appear on team pages, the followed-team home and combined schedule, the league's weekly view, and calendar downloads. If both opponents are followed, the game appears once in the combined schedule and calendar. The PDF does not specify game durations or cheer assignments; no end times or cheer assignments have been invented. Existing booking restrictions and Firebase rules remain unchanged.
