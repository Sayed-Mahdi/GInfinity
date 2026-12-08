# StalkMoney G Split v0.9.3 — Private Smart Receipts checkbox hotfix

## Fix

When uploading a receipt directly to G Split and checking **Also save to my private Smart Receipts**, StalkMoney must not treat an existing personal vault copy as though the user selected the same saved receipt for another group expense.

The group upload stores its own group-authorized attachment. The optional personal receipt-only copy is created or reused in the user's own Smart Receipts vault; it **does not create a bank transaction**. These are independent operations. The `receipt_id` relation remains available to the separate **Use saved receipt** workflow, including its existing duplicate-ID guard.

This update preserves existing split groups, edits, invitations, and receipt attachments. It changes only `backend/split_api.py` and the existing receipt integration test.

## Install

From your StalkMoney project root, unzip the package (`unzip -o ... -d .`). No database migration is required. The uvicorn backend should auto-reload if running with `--reload`. Run:

```sh
source .venv/bin/activate
python scripts/test_split_receipts_v093.py
```

Then test **G Suite > Split Bills > Add expense > Upload receipt** with and without the personal Smart Receipts checkbox. Group members will have access to the attached group copy, not unrestricted access to anyone's private receipt vault.

## Important

Uploading an *identical* receipt file more than once into a group can still create duplicate split expenses; G Split's earlier upload path allowed that. Only explicitly reusing the same **saved receipt ID** inside one group is blocked today. Avoid submitting the same bill twice, and use **Edit** to correct an existing expense. Content-based group upload deduplication would require a separate enhancement.
