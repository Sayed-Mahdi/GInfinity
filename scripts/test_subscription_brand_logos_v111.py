"""StalkMoney v0.11.1: smoke tests for automatic brand logos.

Tests all URL/alias behavior without network access. Does not touch the database.
"""
from pathlib import Path
import subprocess
import json

root = Path(__file__).resolve().parents[1]
source = (root / 'web/lib/subscription-brand-catalog.ts').read_text()
component = (root / 'web/components/subscription-brand-logo.tsx').read_text()
unified = (root / 'web/components/unified-brand-logo.tsx').read_text()
page = (root / 'web/app/subscriptions/page.tsx').read_text()
css = (root / 'web/app/subscriptions/subscriptions.module.css').read_text()

# Rendering moved to the shared UnifiedBrandLogo component.
assert 'UnifiedBrandLogo' in component
assert 'referrerPolicy="no-referrer"' in unified
assert 'loading="lazy"' in unified
assert 'onError' in unified and 'monogram' in unified
assert page.count('<SubscriptionBrandLogo name=') == 3
assert 'SubscriptionBrandLogo name={item.name}' in page
assert 'SubscriptionBrandLogo name={selected.name}' in page
assert 'SubscriptionBrandLogo' in component
assert '.logo img' in css
assert 'Save' in page and 'Add subscription' in page
assert '/api/manual-subscriptions' in page and '/api/subscriptions' in page
assert 'DOMAIN_IN_NAME' in source
assert 'CHARGE_PREFIX' in source

brand_rows = [line.strip() for line in source.splitlines() if line.count('|') >= 2 and line.strip()[0].isalnum()]
assert len(brand_rows) >= 300, f'expected broad brand coverage; found {len(brand_rows)}'

runner = r'''
const fs = require('fs');
const ts = require(require.resolve('typescript', {paths: [process.cwd() + '/web', process.cwd(), '/opt/nvm/versions/node/v22.16.0/lib/node_modules']}));
const catalog = fs.readFileSync(process.argv[1], 'utf8');
const compiled = ts.transpileModule(catalog, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021},reportDiagnostics:true});
if (compiled.diagnostics.some(x=>x.category===1)) {console.error(compiled.diagnostics);process.exit(1);}
let module={exports:{}}; let exports=module.exports;
new Function('module','exports',compiled.outputText)(module,exports);
const {resolveSubscriptionBrand: resolve, SUPPORTED_SUBSCRIPTION_ALIASES: count}=module.exports;
const cases = [
 ['Netflix', 'netflix'],['NETFLIX.COM 8891','netflix'],['SPOTIFY PREMIUM','spotify'],
 ['APPLE.COM/BILL 888','apple'],['Apple Services','apple'],['Apple Music Family','applemusic'],
 ['YouTube Premium','youtube'],['Disney+','disneyplus'],['Amazon Prime','amazonprime'],
 ['Amazon Prime Video','primevideo'],['ChatGPT Plus','openai'],['OpenAI API','openai'],
 ['Adobe Creative Cloud','adobe'],['Google One','google'],['Microsoft 365','microsoft'],
 ['Planet Fitness','planetfitness'],['WALMART PLUS','walmart'],['PAYPAL * NETFLIX.COM 123','netflix'],
 ['Canva Pro Annual','canva'],['Adobe Photoshop 2026','adobephotoshop'],
 ['UnknownBrand.io','unknownbrand'],['Spotify USA 234','spotify'],
 ['O\u2019Reilly Learning','oreilly'],
];
for (const [name, expected] of cases) {
 const actual=resolve(name)?.slug;
 if(actual !== expected) { console.error(JSON.stringify({name,actual,expected})); process.exit(2); }
}
if (resolve('Rent')!==null || resolve('Monthly Payment')!==null) process.exit(3);
if (count < 450) {console.error('too few aliases:',count);process.exit(4)};
console.log(JSON.stringify({brands:count, cases:cases.length}));
'''
result = subprocess.run(['node','-e',runner,str(root/'web/lib/subscription-brand-catalog.ts')],capture_output=True,text=True)
if result.returncode:
    print(result.stdout,result.stderr)
    raise SystemExit(f'Brand matching checks failed: {result.returncode}')
print(f'PASS: {len(brand_rows)} curated brands, {json.loads(result.stdout)["brands"]} aliases, {json.loads(result.stdout)["cases"]} merchant matching examples, automatic fallback, both subscription sources, privacy and financial API preservation')
