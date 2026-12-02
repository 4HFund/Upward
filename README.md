# The Foundery Upward Gym Scheduler

Mobile-friendly gym availability and reservation website for the 2026–27 Upward basketball season.

## Launch
GitHub Pages: Settings → Pages → Deploy from a branch → main → / (root).
Expected public address once enabled: https://4hfund.github.io/Upward/

## Shared reservations
This site needs Firebase Firestore + Authentication for live shared bookings. Create a Firebase project, enable Firestore and Email/Password authentication, and paste your web app's public Firebase configuration into `firebase-config.js`.

**Without Firebase configured, the site displays a preview schedule only, and will not accept bookings.** It never falsely claims a reservation has been saved.

Publish `firestore.rules` as the Firestore security rules. Give approved coaches access by adding their account UID under `coaches/{uid}` with `active:true`, and give administrators a record under `admins/{uid}` with `active:true`. Admins can edit any slot and coaches can only cancel their own.

## Schedule
- Monday–Sunday 5–9 PM, one-hour blocks.
- Saturdays before January 9, 2027: 9 AM–9 PM (editable in `app.js`).
- Starting January 9, Saturdays are reserved for games.
- Recurring practice holds can be managed by an administrator in the same schedule interface.
- All schedule times are America/New_York.

### Important
The training notes do not provide specific assigned-team practice times. No real practices have been prepopulated. An administrator must block out the existing practice schedule before distributing the link, to prevent double bookings.

Actual gym occupation is not independently detected. "In use" refers to calendar reservations.
