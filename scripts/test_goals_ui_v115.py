from pathlib import Path
import re

page=Path('web/app/goals/page.tsx')
css=Path('web/app/goals/goals.module.css')
assert page.is_file() and css.is_file(), 'Goals v0.11.5 files missing.'
t=page.read_text()
s=css.read_text()
checks={
 'Own stylesheet prevents changes to other planning pages':'./goals.module.css' in t,
 'Existing goals API reused':'goalsApi.list()' in t,
 'Create goal':'goalsApi.create(draft)' in t,
 'Edit goal':'goalsApi.update(editingId,draft)' in t,
 'Delete goal':'goalsApi.remove(active.id)' in t,
 'Record contribution and withdrawal':'goalsApi.entry(active.id' in t and 'withdrawal' in t,
 'No automatic bank transfer':'This is a manual planning entry, not a bank transfer.' in t,
 'New Goal button':'New Goal' in t,
 'Add Contribution':'Add Contribution' in t,
 'Manage action':'Manage Goal' in t,
 '4 overview metrics':all(x in t for x in ['Active Goals','Total Saved','Remaining','Completed']),
 'Goal progress shown':'role="progressbar"' in t,
 'Goal deadline':'prettyDate(g.target_date)' in t,
 'Global and per-goal activity':'filterId===null||e.goalId===filterId' in t,
 'Dated activity':'prettyDate(e.entry_date)' in t,
 'View all activity':'View all' in t,
 'Protected deletion':'window.confirm(' in t,
 'Responsive cards':'@media(max-width:1050px)' in s,
 'Goal forms in modal':'<dialog ref={modal}' in t,
 'No embedded permanent contribution form':'popup==="contribution"&&active' in t,
 'Goal guide':'Goals Guide' in t,
 'Budget API untouched':'budgetsApi' not in t,
}
classes=set(re.findall(r'\bs\.([A-Za-z][A-Za-z0-9]*)', t))
css_classes=set(re.findall(r'\.([a-zA-Z][a-zA-Z0-9_-]*)\b',s))
checks['All Goals class names have CSS rules']=classes<=css_classes
for name,ok in checks.items():
    if not ok: raise AssertionError(f'FAIL: {name}')
print(f'PASS: {len(checks)} Goals v0.11.5 structural checks')
