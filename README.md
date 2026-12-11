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

The scheduler retains the existing conservative shared-slot policy: Monday 5–6 PM and Wednesday 6–7 PM and 7–8 PM. Other times are unavailable unless the coordinator verifies and updates both the client and security rules. Saturdays from January 9 are reserved for games. One reservation covers the shared gym hour, not a separately reservable Gym 1 or Gym 2. Published practices have their assigned gym locations. All times are Eastern.

Coach-only booking records and recurring holds are protected by Firestore rules. The website does not display unverified hours as open, and requests are checked against the season's confirmed dates, past times, existing reservations and active weekly holds. Actual occupancy is not independently detected.

## Data and changes

Do not add real child names, family contact information or private team content to the public parent directory. Update `practiceRows` and dates only from an approved schedule. Review and test the Firebase rules before publishing.

## Self-service coach registration

Share https://4hfund.github.io/Upward/?register=1 with coaches. They create an Email/Password account, verify their email, sign in and submit their name and team. Firestore allows only an inactive, unreviewed request for their own verified UID; they cannot approve themselves. Existing coach documents still work. The administrator signs in and opens Manage coaches to approve, decline, disable or re-enable requests. No Firebase UID copying is required for new coaches after the initial admin bootstrap. Disabling a coach does not delete their account, cancel existing reservations, or change private Gators membership. Publish the complete latest Firestore rules before testing self-registration. Check that the Firebase Authentication email template and authorized domain are configured for verification and reset emails.

Test with a separate coach account: register, verify, submit request, check no reservation access before approval, approve from the admin account, sign in as coach, test booking, then disable and verify access is removed. Test that signed-out users and non-admins cannot list coaches or change their roles.
