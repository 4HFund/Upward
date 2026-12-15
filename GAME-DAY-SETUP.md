# Game Day Studio — submission launch

No Suno integration, audio upload, Storage setup or API keys are needed.

## One-time Firebase setup

1. In Firebase Console open project foundery-upward-5f8bd → Firestore Database → Rules.
2. Compare the live rules with the repository's firestore.rules. Add the new /introTeams match block to the existing rules inside match /databases/{database}/documents, preserving other live rules. If the live rules otherwise match the repository, you can paste the complete file. Publish.
3. Open the deployed Game Day Studio through More or /game-day.html and sign in as an existing administrator.
4. For each participating team, open the team and assign its approved coach. The assignment creates the team record automatically. One approved coach per team may submit; the same coach may be assigned multiple teams. Do not assign the wrong coach to a roster containing children's names.
5. Test with dummy names and an assigned coach account. Verify the administrator receives the submission and that a different coach, pending coach, and signed-out visitor cannot read or edit it. Remove dummy data before sharing.
6. Share the Game Day Studio link with participating coaches.

## Administration

The dashboard tracks 23 teams, submitted and outstanding forms, and teams missing basketball jersey numbers. Open a team to view or edit its answers, copy them, or download them as text. Download all submissions from the dashboard. Coaches may return and update their answers. Data is stored in Firestore, not automatically emailed.

Eight roster rows appear by default; coaches can add up to 30. Names and pronunciations should be authorized for game-day announcements. Do not publish roster exports or submit them to third-party services without appropriate permission.

Existing scheduler and family app rules are unchanged in the repository. Firebase live rules, actual authentication, and end-to-end submission have not been verified by the code author.
