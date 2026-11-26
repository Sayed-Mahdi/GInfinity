"""Static regression checks for compact G Split v0.11.2."""
from pathlib import Path
root=Path(__file__).resolve().parents[1]
page=(root/'web/app/g-suite/split/page.tsx').read_text()
css=(root/'web/app/g-suite/split/split.module.css').read_text()
api=(root/'backend/split_chat_api.py').read_text()
for name in ('Groups','People','Inbox','Expenses','Activity','Load older messages','Message your group', 'Member details'):
    assert name in page, f'Missing UI element: {name}'
for css_rule in ('.groupList{height:205px;max-height:205px;', '.peopleScroll{height:190px;', '.chatScroll{height:320px;', '.activityScroll{max-height:355px;'):
    assert css_rule in css, f'Missing fixed-scrolling rule {css_rule}'
for key in ('addExpense','removeExpense','clearActivityNotifications','updateGroupName','createGroup','showMembers','inviteMember','settle','viewReceipt'):
    assert key in page, f'Old G Split behavior lost: {key}'
for key in ('permitted_group(db, group_id, user.id)','sender_user_id != user_id','mark_chat_read','ChatMessageCreate'):
    assert key in api, f'Missing chat protection: {key}'
assert "const [groupSearch, setGroupSearch]" in page
assert "setSelectedMemberId(m.id)" in page
assert 'type="submit" disabled={!chatDraft.trim() || chatSending}' in page
print('PASS: fixed-scroll Groups/People, private Inbox, member profiles, group search, activity and existing expense/receipt/settlement controls')
