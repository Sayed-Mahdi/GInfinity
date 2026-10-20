"""Read-only v0.9 checks. Uses an in-memory database; no real data modified."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from datetime import date
from decimal import Decimal
from sqlalchemy import Column, ForeignKeyConstraint, Integer, Table, create_engine
from sqlalchemy.orm import Session

from backend.models import Base, Transaction
from backend.receipt_quality import normalized_items, quality_warnings
from backend.financial_insights import build_insights


def main():
    receipt = {'purchase_date': '2024-12-21', 'total': '1080.07', 'tax': '70.65', 'items': [
        {'name': 'LG 65 inch Smart TV', 'quantity': 1, 'price': '998.00'},
        {'name': 'Jolly Rancher', 'quantity': 1, 'price': '11.42'},
        {'name': 'TEND', 'quantity': 1, 'price': '1080.07'},
        {'name': 'SALES TAX', 'quantity': 1, 'price': '70.65'},
    ]}
    assert not quality_warnings(receipt)
    assert len(receipt['items']) == 2
    assert receipt['items'][0]['name'] == 'LG 65 inch Smart TV'
    assert not normalized_items([{'name': 'SUBTOTAL', 'price': '2.00'}], '20.00')
    missing = {'purchase_date': '', 'total': '20.00', 'tax': '0.00', 'items': [
        {'name': 'bread', 'price': '2.00', 'quantity': 1}]}
    assert len(quality_warnings(missing)) == 2

    Table('users', Base.metadata, Column('id', Integer, primary_key=True), extend_existing=True)
    Table('accounts', Base.metadata, Column('id', Integer, primary_key=True),
          Column('user_id', Integer, primary_key=True), extend_existing=True)
    engine = create_engine('sqlite+pysqlite:///:memory:')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            Transaction(user_id=1, account_id=None, kind='expense', amount=Decimal('20'), category='Food',
                        description='Test grocery', transaction_date=date(2026, 9, 10)),
            Transaction(user_id=1, account_id=None, kind='expense', amount=Decimal('45'), category='Food',
                        description='Test grocery', transaction_date=date(2026, 10, 12)),
            Transaction(user_id=1, account_id=None, kind='expense', amount=Decimal('15'), category='Transport',
                        description='Test transport', transaction_date=date(2026, 10, 13)),
            Transaction(user_id=2, account_id=None, kind='expense', amount=Decimal('99999'), category='Food',
                        description='Other user must not appear', transaction_date=date(2026, 10, 13)),
        ])
        db.commit()
        insights = build_insights(db, 1, date(2026, 10, 1), date(2026, 11, 1))
        assert insights['expense_total'] == '60.00', insights
        assert insights['previous_expense_total'] == '20.00', insights
        assert insights['change'] == '40.00', insights
        assert insights['top_category']['name'] == 'Food', insights
        assert insights['data_status'] == 'both_months', insights
        print('PASS: receipt summary filtering, arithmetic review and owner-scoped spending insights')


if __name__ == '__main__':
    main()
