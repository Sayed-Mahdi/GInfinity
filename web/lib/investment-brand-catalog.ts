/**
 * Curated public ticker -> company/fund website mappings for visual-only asset logos.
 * No account or price data is ever sent to an image service. Unknown tickers use
 * the existing subscription brand resolver by display name, then a letter tile.
 *
 * Entries are not securities master data. They MUST NOT be used for trade,
 * pricing, valuation, ticker validation, or investment recommendations.
 */
import { resolveSubscriptionBrand } from "@/lib/subscription-brand-catalog";

type Brand = { slug: string; domain: string; label: string };

const STOCKS = `
NVDA|nvidia|nvidia.com|NVIDIA
AAPL|apple|apple.com|Apple
MSFT|microsoft|microsoft.com|Microsoft
AMZN|amazon|amazon.com|Amazon
GOOGL|google|google.com|Alphabet
GOOG|google|google.com|Alphabet
META|meta|meta.com|Meta
TSLA|tesla|tesla.com|Tesla
AMD|amd|amd.com|AMD
INTC|intel|intel.com|Intel
AVGO|broadcom|broadcom.com|Broadcom
TSM|tsmc|tsmc.com|TSMC
ARM|arm|arm.com|Arm
QCOM|qualcomm|qualcomm.com|Qualcomm
MU|microntechnology|micron.com|Micron
ASML|asml|asml.com|ASML
AMAT|appliedmaterials|appliedmaterials.com|Applied Materials
LRCX|lamresearch|lamresearch.com|Lam Research
KLAC|kla|kla.com|KLA
TXN|texasinstruments|ti.com|Texas Instruments
ADI|analogdevices|analog.com|Analog Devices
SMCI|supermicro|supermicro.com|Supermicro
DELL|dell|dell.com|Dell
HPE|hewlettpackardenterprise|hpe.com|HPE
HPQ|hp|hp.com|HP
IBM|ibm|ibm.com|IBM
ORCL|oracle|oracle.com|Oracle
CRM|salesforce|salesforce.com|Salesforce
NOW|servicenow|servicenow.com|ServiceNow
ADBE|adobe|adobe.com|Adobe
PLTR|palantir|palantir.com|Palantir
SNOW|snowflake|snowflake.com|Snowflake
DDOG|datadog|datadoghq.com|Datadog
NET|cloudflare|cloudflare.com|Cloudflare
CRWD|crowdstrike|crowdstrike.com|CrowdStrike
PANW|paloaltonetworks|paloaltonetworks.com|Palo Alto Networks
ZS|zscaler|zscaler.com|Zscaler
OKTA|okta|okta.com|Okta
MDB|mongodb|mongodb.com|MongoDB
TEAM|atlassian|atlassian.com|Atlassian
SHOP|shopify|shopify.com|Shopify
UBER|uber|uber.com|Uber
LYFT|lyft|lyft.com|Lyft
ABNB|airbnb|airbnb.com|Airbnb
DASH|doordash|doordash.com|DoorDash
NFLX|netflix|netflix.com|Netflix
DIS|disney|disney.com|Disney
WBD|warnerbros|wbd.com|Warner Bros. Discovery
SPOT|spotify|spotify.com|Spotify
RBLX|roblox|roblox.com|Roblox
EA|ea|ea.com|Electronic Arts
TTWO|rockstargames|take2games.com|Take-Two
SONY|sony|sony.com|Sony
BABA|alibabadotcom|alibaba.com|Alibaba
PDD|pinduoduo|pddholdings.com|PDD
JD|jd|jd.com|JD.com
BIDU|baidu|baidu.com|Baidu
MELI|mercadolibre|mercadolibre.com|MercadoLibre
SE|shopee|sea.com|Sea Limited
PYPL|paypal|paypal.com|PayPal
SQ|square|block.xyz|Block
XYZ|square|block.xyz|Block
COIN|coinbase|coinbase.com|Coinbase
HOOD|robinhood|robinhood.com|Robinhood
SOFI|sofi|sofi.com|SoFi
AFRM|affirm|affirm.com|Affirm
V|visa|visa.com|Visa
MA|mastercard|mastercard.com|Mastercard
AXP|americanexpress|americanexpress.com|American Express
JPM|jpmorgan|jpmorganchase.com|JPMorgan Chase
BAC|bankofamerica|bankofamerica.com|Bank of America
WFC|wellsfargo|wellsfargo.com|Wells Fargo
C|citigroup|citigroup.com|Citigroup
GS|goldmansachs|goldmansachs.com|Goldman Sachs
MS|morganstanley|morganstanley.com|Morgan Stanley
SCHW|charlesschwab|schwab.com|Charles Schwab
BLK|blackrock|blackrock.com|BlackRock
BRK.A|berkshirehathaway|berkshirehathaway.com|Berkshire Hathaway
BRK.B|berkshirehathaway|berkshirehathaway.com|Berkshire Hathaway
UNH|unitedhealthgroup|unitedhealthgroup.com|UnitedHealth
JNJ|johnsonandjohnson|jnj.com|Johnson & Johnson
PFE|pfizer|pfizer.com|Pfizer
MRNA|moderna|modernatx.com|Moderna
LLY|elililly|lilly.com|Eli Lilly
NVO|novonordisk|novonordisk.com|Novo Nordisk
ABBV|abbvie|abbvie.com|AbbVie
TMO|thermofisher|thermofisher.com|Thermo Fisher
ISRG|intuitivesurgical|intuitive.com|Intuitive Surgical
WMT|walmart|walmart.com|Walmart
COST|costco|costco.com|Costco
TGT|target|target.com|Target
HD|thehomedepot|homedepot.com|Home Depot
LOW|lowes|lowes.com|Lowe's
NKE|nike|nike.com|Nike
LULU|lululemon|lululemon.com|Lululemon
SBUX|starbucks|starbucks.com|Starbucks
MCD|mcdonalds|mcdonalds.com|McDonald's
CMG|chipotle|chipotle.com|Chipotle
KO|cocacola|coca-cola.com|Coca-Cola
PEP|pepsi|pepsico.com|PepsiCo
PG|proctergamble|pg.com|Procter & Gamble
UL|unilever|unilever.com|Unilever
O|realtyincome|realtyincome.com|Realty Income
CAT|caterpillar|caterpillar.com|Caterpillar
GE|ge|ge.com|GE
GEV|gevernova|gevernova.com|GE Vernova
BA|boeing|boeing.com|Boeing
LMT|lockheedmartin|lockheedmartin.com|Lockheed Martin
RTX|rtx|rtx.com|RTX
F|ford|ford.com|Ford
GM|generalmotors|gm.com|General Motors
RIVN|rivian|rivian.com|Rivian
LCID|lucidmotors|lucidmotors.com|Lucid
TM|toyota|toyota.com|Toyota
HMC|honda|honda.com|Honda
XOM|exxonmobil|exxonmobil.com|ExxonMobil
CVX|chevron|chevron.com|Chevron
COP|conocophillips|conocophillips.com|ConocoPhillips
NOC|northropgrumman|northropgrumman.com|Northrop Grumman
SPY|spdr|ssga.com|SPDR S&P 500 ETF
IVV|ishares|ishares.com|iShares Core S&P 500 ETF
VOO|vanguard|vanguard.com|Vanguard S&P 500 ETF
VTI|vanguard|vanguard.com|Vanguard Total Stock Market ETF
VT|vanguard|vanguard.com|Vanguard Total World Stock ETF
VXUS|vanguard|vanguard.com|Vanguard Total International Stock ETF
VUG|vanguard|vanguard.com|Vanguard Growth ETF
VTV|vanguard|vanguard.com|Vanguard Value ETF
VYM|vanguard|vanguard.com|Vanguard High Dividend Yield ETF
QQQ|invesco|invesco.com|Invesco QQQ ETF
QQQM|invesco|invesco.com|Invesco Nasdaq 100 ETF
DIA|spdr|ssga.com|SPDR Dow Jones ETF
IWM|ishares|ishares.com|iShares Russell 2000 ETF
EFA|ishares|ishares.com|iShares MSCI EAFE ETF
EEM|ishares|ishares.com|iShares Emerging Markets ETF
AGG|ishares|ishares.com|iShares Core US Aggregate Bond ETF
BND|vanguard|vanguard.com|Vanguard Total Bond Market ETF
SCHD|charlesschwab|schwab.com|Schwab U.S. Dividend Equity ETF
SCHG|charlesschwab|schwab.com|Schwab U.S. Large-Cap Growth ETF
SPLG|spdr|ssga.com|SPDR Portfolio S&P 500 ETF
GLD|spdr|ssga.com|SPDR Gold Shares
SLV|ishares|ishares.com|iShares Silver Trust
IBIT|ishares|ishares.com|iShares Bitcoin Trust
FBTC|fidelity|fidelity.com|Fidelity Wise Origin Bitcoin Fund
BTC|bitcoin|bitcoin.org|Bitcoin
XBT|bitcoin|bitcoin.org|Bitcoin
ETH|ethereum|ethereum.org|Ethereum
SOL|solana|solana.com|Solana
DOGE|dogecoin|dogecoin.com|Dogecoin
ADA|cardano|cardano.org|Cardano
XRP|xrp|xrpl.org|XRP
`;

const known = new Map<string, Brand>();
for (const line of STOCKS.trim().split("\n")) {
  const [symbol, slug, domain, label] = line.trim().split("|");
  if (symbol && slug && domain && label) known.set(symbol, { slug, domain, label });
}

/** Symbol lookup first, shared subscription brand directory second. */
export function resolveInvestmentBrand(symbol: string, name: string): Brand | null {
  const byTicker = known.get(symbol.trim().toUpperCase().replace(/\s+/g, ""));
  if (byTicker) return byTicker;
  const shared = resolveSubscriptionBrand(name);
  if (shared && shared.slug && !/\s/.test(shared.slug)) return shared;
  return null;
}
export const COVERED_INVESTMENT_TICKERS = known.size;
