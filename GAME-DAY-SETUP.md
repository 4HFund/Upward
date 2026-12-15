# Game Day Studio — 2026–27

## What is included
- The More menu links to Game Day Studio, using the existing Firebase coach account.
- Coordinators see all 23 published teams, filter by status, assign a single approved coach per team, edit the roster, track missing jersey numbers, add shared production notes, and generate editable Suno style and script starting prompts.
- Coaches see only teams assigned to their account, submit a creative brief with eight initial roster spots (up to 30), review private audio, approve or request changes.
- Pipeline: Not submitted → Submitted → In production → Coach review → Coach approved → Game-day ready. Requested changes return to production. Replacing an audio version or reassigning an approving coach resets approval.
- The prompt helper is local template generation, not a Suno API integration. Review pronunciation, duration, safety and permission to use children's names before copying into any third-party service. Do not share roster or audio links publicly.
- Basketball jersey numbers can be left blank initially; they are required before sending for review and marking ready. Cheer jersey numbers are optional.

## Launch checklist (Firebase Console, project foundery-upward-5f8bd)
1. Compare the live Firestore rules with the repository. Add the new /introTeams match block to the live rules (do not overwrite unrelated newer rules), then publish. Existing booking and family rules are unchanged in this branch.
2. Confirm Cloud Storage is enabled for the configured bucket and billing is appropriate. The repository had no Storage rules; review the existing live rules before adding the intro-audio match and helper functions from storage.rules. Do not remove unrelated permissions; ensure no existing broad allow rule grants public access to intro-audio. Firebase may request permission for Storage rules to access Firestore; review and enable the required cross-service IAM permission. Never use public read/write rules.
3. Configure the Cloud Storage bucket CORS to allow GET/HEAD from the actual site origins (https://upward.thefoundery.church and https://4hfund.github.io). Firebase getBlob uses authenticated reads rather than publishing download-token URLs. Use the example cors.json with your authorized bucket tooling, or follow Firebase's official instructions. CORS is not an authorization rule.
4. Merge the review PR only after steps 1–3, or stage it in a separate test deployment first. Verify the GitHub Pages deployment. No Firebase changes are made by merging a GitHub PR.
5. In Game Day Studio, open a team and assign its approved coach. Repeat for participating teams. The assignment creates the team document, so there is no manual data entry in Firebase. A coach can be assigned multiple teams, but each team has one designated submitting coach.
6. Test with a coordinator, assigned approved coach, different approved coach, pending coach and signed-out browser. Use dummy names and sample audio first; verify that no unauthorized account can read team documents or audio. Test upload, review, request changes, replacement, approval and download, then verify actual duration with the dry run. The browser/Firebase workflow and rules have not been live-tested.
7. Do not put player names in GitHub issues, commits or public test data. Before exporting to an external AI tool, confirm permission to use the announced names and the service's data practices.

## Notes
The audio is uploaded to a unique Storage object for each version and old objects are removed on a best-effort basis. A failed deletion may leave an admin-accessible orphan; clean it up in Storage. Production notes are shared with the assigned coach, not confidential admin notes. No notifications are sent automatically; tell coaches when audio is ready for review. The roster and preview are not available to anonymous parents. Each approved recording is downloadable individually by coordinators.

The site does not enforce a fixed 8-player minimum because absent players or smaller teams may need an exception. Eight input spots are always shown. The timing target is provisional until the dry run. No sample child data is included.
