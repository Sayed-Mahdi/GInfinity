"""Budget categories match spending regardless of case or extra spaces (no network)."""
from test_v04 import bearer, fixture_app  # noqa: F401  (pytest fixture reuse)


def spend(client, category, amount):
    response = client.post('/api/transactions', headers=bearer('test-token-a'), json={
        'kind': 'expense', 'amount': amount, 'category': category, 'description': None,
        'transaction_date': '2026-10-12', 'account_id': None})
    assert response.status_code == 201, response.text


def test_budget_matches_categories_with_extra_spaces_and_case(fixture_app):
    a, _, _ = fixture_app
    spend(a, 'Eating  Out', '20.00')    # double space
    spend(a, ' eating out ', '5.50')    # different case, padded
    spend(a, 'Groceries', '40.00')
    response = a.post('/api/planning/budgets', headers=bearer('test-token-a'),
                      json={'month': '2026-10', 'category': 'Eating Out', 'limit_amount': '100'})
    assert response.status_code == 201, response.text
    view = response.json()
    budget = view['budgets'][0]
    assert budget['spent'] == '25.50' and budget['remaining'] == '74.50'
    assert view['unbudgeted_spending'] == '40.00' and view['total_expenses'] == '65.50'
    # One row per real category in "categories used", not one per spelling.
    assert sorted((c['category'].casefold(), c['spent']) for c in view['categories_used']) == [
        ('eating out', '25.50'), ('groceries', '40.00')]
