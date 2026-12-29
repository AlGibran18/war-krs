# Backup and rollback of the public page

Phase 8 replaces the look of the public page. This document says which version was online before, and how to bring it back.

## The saved version

| What | Value |
| --- | --- |
| Address | `https://algibran18.github.io/war-krs/` |
| Commit | `338ffc7067406aa26c02480153f075b16b5625fc`, the merge of PR 12 |
| Deployed | 28 December 2026, 21:34 UTC, by the workflow `pages.yml` |
| Tag | `production-2026-12-29` |
| Branch | `backup/production-2026-12-29` |

The tag is the reference. Nothing is ever committed to the backup branch. The tag and the branch exist only on the computer of the owner until the owner allows a push. The commit itself is already part of `main` on GitHub.

The release `v1.0.0` is one merge older and is not the version that was online.

**Checked on 29 December 2026:** the page was built from the tag. `index.html`, `en/index.html`, the font, its license, and the icon were identical to the files online, byte for byte. The two preview pictures come from a browser and were not compared.

## The version before the new design

The page of Phase 8C is the commit `75b7ebc`, the merge of PR 14. To bring back only this version, revert the merge of Phase 8D with the steps below, and compare with `75b7ebc` instead of the tag in step 3. Links to a moment that were copied from the deep dive then open the deep dive without the replay.

## Look at the old page

This does not change the working folder.

```
git worktree add ../war-krs-old production-2026-12-29
node ../war-krs-old/demo/build.mjs
```

Open `../war-krs-old/demo/dist/index.html`. Remove the folder with `git worktree remove --force ../war-krs-old`.

## Bring the old page back

The page is published only when `main` changes, so a rollback is a normal PR.

1. Find the merge commit of the new design with `git log --merges --oneline main`.
2. Create a branch from `main`, and run `git revert -m 1 <merge commit>`. When several PRs changed the page, revert them one by one, the newest first.
3. Run `git diff --stat production-2026-12-29 -- demo README.md README.id.md .github/workflows/pages.yml`. No output means that the old page is back.
4. Open a PR, wait for CI, and merge it. The workflow publishes the old page.

**What a rollback removes:** version 1.0.0 has no deep dive. After a rollback, `/war-krs/teknis/` and `/war-krs/en/engineering/` answer with "404", also from links that were shared. The addresses `/war-krs/` and `/war-krs/en/` and the anchors `#sebab`, `#bukti`, and `#rebutan` work in both versions.

`main` is never reset or force pushed. The new design stays in the history and can return later by reverting the revert.

**Rehearsed on 29 December 2026** in a separate copy of the repository: a merge that changed, added, and deleted files of the page was reverted, and no file was different from the tag. The deployment itself was not rehearsed, because that would change the live page.
