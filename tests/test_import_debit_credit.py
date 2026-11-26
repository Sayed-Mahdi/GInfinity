"""Statement CSVs that fill the unused Debit/Credit column with 0.00 or '-' import correctly."""
from backend.imports_api import parse_csv_bytes

CSV = (b"Date,Description,Debit,Credit\n"
       b"2026-10-01,COFFEE SHOP,4.50,0.00\n"
       b"2026-10-02,PAYROLL,0.00,1200.00\n"
       b"2026-10-03,GROCERY,$12.00,-\n"
       b"2026-10-04,BOTH FILLED,5.00,6.00\n"
       b"2026-10-05,BOTH ZERO,0.00,0.00\n")


def test_zero_filled_columns_are_treated_as_empty():
    rows = {r['index']: r for r in parse_csv_bytes(CSV, 'positive_income')}
    assert [(rows[i]['kind'], rows[i]['amount'], rows[i]['error']) for i in range(3)] == [
        ('expense', '4.50', None), ('income', '1200.00', None), ('expense', '12.00', None)]
    # Ambiguous rows are still rejected, and show their text so the user can find them.
    for i, label in ((3, 'BOTH FILLED'), (4, 'BOTH ZERO')):
        assert rows[i]['error'] == 'Exactly one Debit or Credit amount is required'
        assert rows[i]['description'] == label and rows[i]['date'] == f'2026-10-0{i + 1}'
