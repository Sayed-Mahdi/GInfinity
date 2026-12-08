"""Fast, dependency-light smoke checks. Does not touch a database or Ollama."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from backend.receipt_items import extract_items

sample = '''WALMART
LG 65 CLASS SMART TV 998.00
JOLLY RANCHER 11.42
SUBTOTAL 1009.42
TAX 70.65
TOTAL 1080.07
TEND 1080.07
CHANGE 0.00
'''
items = extract_items(sample, '1080.07')
assert [i['name'] for i in items] == ['LG 65 CLASS SMART TV', 'JOLLY RANCHER'], items
assert [i['price'] for i in items] == ['998.00', '11.42'], items

# Malformed summary rows must not become merchandise.
assert extract_items('MILK 4.29\nBREAD 3.50\nSUBTOTAL 7.79\nTEND 8.29', '8.29') == [
    {'name': 'MILK', 'quantity': '1', 'price': '4.29'},
    {'name': 'BREAD', 'quantity': '1', 'price': '3.50'},
]
print('PASS: item parser excludes tax/tender/total and retains merchandise')
print('NOTE: live vision, model downloads, and microphone require testing in your StalkMoney WSL installation')
