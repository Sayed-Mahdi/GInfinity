"""Leftover cents in Split Bills rotate between members instead of always hitting the first one."""
from collections import Counter
from decimal import Decimal

from backend.split_api import allocations

MEMBERS = [11, 12, 13]


def test_equal_split_rotates_the_leftover_cent():
    extra = Counter()
    for expense_id in (1, 2, 3):
        shares = allocations(Decimal("10.00"), "equal", MEMBERS, [], rotate=expense_id)
        assert sum(shares.values()) == 1000
        extra[max(shares, key=shares.get)] += 1
    assert extra == {11: 1, 12: 1, 13: 1}


def test_two_leftover_cents_rotate_and_totals_stay_exact():
    # $0.05 between 3 people: two members pay 2 cents, one pays 1 cent.
    seen = set()
    for expense_id in range(3):
        shares = allocations(Decimal("0.05"), "equal", MEMBERS, [], rotate=expense_id)
        assert sum(shares.values()) == 5 and sorted(shares.values()) == [1, 2, 2]
        seen.add(min(shares, key=shares.get))
    assert seen == set(MEMBERS)


def test_percentage_ties_rotate_too():
    inputs = [(11, Decimal("50")), (12, Decimal("50"))]
    first = allocations(Decimal("0.01"), "percentage", [11, 12], inputs, rotate=0)
    second = allocations(Decimal("0.01"), "percentage", [11, 12], inputs, rotate=1)
    assert first == {11: 1, 12: 0} and second == {11: 0, 12: 1}


def test_custom_split_is_unchanged_by_rotation():
    inputs = [(11, Decimal("7.00")), (12, Decimal("3.00")), (13, Decimal("0"))]
    for rotate in range(3):
        assert allocations(Decimal("10.00"), "custom", MEMBERS, inputs, rotate=rotate) == {11: 700, 12: 300, 13: 0}
