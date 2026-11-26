"""Offline regression checks for the Import Statements v0.10.7 UI patch."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
page = (ROOT / "web/app/imports/page.tsx").read_text()
css = (ROOT / "web/app/imports/imports.module.css").read_text()
shell = (ROOT / "web/components/app-shell.tsx").read_text()
checks = {
    "Single compact page heading": page.count('<GSuiteToolHeader title="Import Statements"') == 1 and "<h1" not in page,
    "Import guide inline link": 'className={styles.guideLink}' in page and 'CircleHelp size={17}' in page and '> Import guide' in page,
    "Upload statement action": "Upload Statement" in page and "onClick={openUpload}" in page,
    "Welcome prompt": "Upload your bank statement" in page and "Choose PDF or CSV" in page,
    "Upload form only inside modal": page.index('<dialog className={styles.dialog} ref={uploadDialog}') < page.index('Bank statement (CSV or PDF)'),
    "Native accessible dialogs": 'aria-labelledby="upload-dialog-title"' in page and 'aria-labelledby="import-guide-title"' in page,
    "Original account API": "api.accounts()" in page,
    "Original preview API": "api.previewImport(formData())" in page,
    "Original commit API": "api.commitImport(data)" in page,
    "Original preview signature": 'data.append("sha256", preview.sha256)' in page,
    "Selection payload": 'data.append("selected", JSON.stringify(selected))' in page,
    "Category corrections": 'data.append("categories", JSON.stringify(categories))' in page,
    "Duplicate guard": "!row.duplicate" in page,
    "Review guard": "!row.needs_review" in page,
    "Invalid row guard": "!row.error" in page,
    "Explicit approval": "selected.length === 0" in page and 'onClick={handleCommit}' in page,
    "Unchanged row editing": "categories[String(row.index)] ?? row.category" in page,
    "No duplicate breadcrumb": 'className="breadcrumb"' not in shell,
    "Dialog theme": 'background:var(--surface)' in css and 'color:var(--text)' in css,
    "Responsive breakpoints": "@media(max-width:680px)" in css,
    "No marketing hero": "Import your activity." not in page and 'MONEY / IMPORT STATEMENT' not in page,
}
failed = [label for label, ok in checks.items() if not ok]
if failed:
    for f in failed: print('FAIL:', f)
    raise SystemExit(1)
print(f"PASS: {len(checks)} Import Statements checks — compact UI, dialogs, statement preview, review protections, theme, responsive layout")
