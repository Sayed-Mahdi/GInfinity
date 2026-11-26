"""Checks for compact G Split UI without touching user financial data."""
from pathlib import Path
root=Path(__file__).resolve().parents[1]
page=(root/'web/app/g-suite/split/page.tsx').read_text()
css=(root/'web/app/g-suite/split/split.module.css').read_text()
api=(root/'web/lib/api.ts').read_text()
shell=(root/'web/components/app-shell.tsx').read_text()
for text in ('Split Bills','Add member','Invite link','Edit group','Delete group','Clear notifications','View full history','setShowMembers','updateGroupName','clearActivityNotifications','shareLink','setShowExpense','startExpense','previewSmartReceipt','uploadSplitExpense','recorded'): 
    if text not in page: raise AssertionError(f'Missing {text}')
assert 'G SUITE / SHARED FINANCES' not in page
assert 'group.is_owner && !m.is_linked' in page
assert 'Only empty groups without recorded expenses' in page
assert 'group.unread_count' in page
assert 'setInterval' in page and '20000' in page
assert 'Notifications cleared for you. Shared activity history was kept.' in page
assert '(group.activity || [])' in page and 'describeChanges(a)' in page
assert 'renameSplitGroup' in api and 'clearSplitNotifications' in api
assert 'className="breadcrumb"' not in shell
for name in ['groupTools','modalBackdrop','compactModal','modalDanger','unreadPill','notificationList']:
    assert f'.{name}' in css,name
assert 'var(--surface)' in css and 'var(--text)' in css
print('PASS: compact G Split UI, edit/delete group dialog, add/invite members, unread activity, per-user clear, receipt/expense actions, shell header')
