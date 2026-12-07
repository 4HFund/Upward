# The Swamp — Gators 2027
This mobile-first family app uses the existing Upward Firebase project. It is not ready for real family information until the following configuration and access tests are complete.

## Launch checklist
1. In Firebase Console, open foundery-upward-5f8bd > Firestore Database > Rules. Review the **complete** updated repository root firestore.rules and publish it (preserves scheduler rules). Verify the existing scheduler still works. Committing rules to GitHub does not deploy them.
2. In Authentication > Sign-in method verify Email/Password is enabled. In Settings > Authorized domains verify the GitHub Pages/custom host is allowed.
3. Existing active scheduler admins may sign in as Gators coordinators. To grant a specific adult coach access, create their Authentication user, copy its UID, and create document teams/gators-2027/members/UID with name (string), role (string: coach), active (boolean: true). No parent can grant themselves coach access.
4. For each parent, create an adult Authentication user using their email and a unique temporary password. Send credentials privately; use password reset to set their own password. Copy the UID and approve the family in Coach dashboard. Do not create child accounts or add a public roster. Never share credentials in the repo.
5. Test with an admin, an approved parent, an unapproved account and a signed-out browser. Verify unapproved users cannot read any team post or response, parent A cannot read parent B's RSVP, pending posts cannot be read by parents, parents cannot promote themselves, and revoked users lose server access. Test a real photo only after these checks and consent.
6. Verify the GitHub Pages deployment for /gators/; use the configured Pages hostname. iPhone: Safari Share > Add to Home Screen. Android: browser menu > Add to Home screen. No offline private-content cache is installed.

## Features
Approved family login, moderated photo/text community, prayer/encouragement, practice schedule, coach-created games/events and cancellations, per-family RSVPs, snack volunteering, calendar download (.ics snapshot, not live subscription), approved photo/memory timeline and browser Print to PDF, coach member management and response lists.

Practice defaults match the existing scheduler: Tuesday 6–7 PM, Gym 1, December 15 through March 2. Confirm holiday exceptions and publish cancellations/changes. Season games begin January 9 but opponent-specific events must be entered.

Photos are compressed to JPEG under 240 KB and stored in private Firestore documents for this small pilot, not public GitHub assets or public storage URLs. Limit uploads to a modest number and monitor Firestore usage. No comments, reactions, video uploads, direct messaging, automated alerts or personalized PDFs in this release. Print is a shared chronological yearbook, not an individualized book. Access revocation cannot retract content already viewed, downloaded or printed. The code is a first release; verify rules in Firebase and test on real devices before inviting families.
