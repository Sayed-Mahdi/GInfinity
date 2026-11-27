/**
 * Brand hints for subscription merchants.
 * Logos ship in public/g-logos (scripts/build_brand_logos.py); brands without one use
 * their site icon via this app's /brand-icon, then an initial.
 *
 * Format: simple-icons-slug | public company domain | accepted billing names / aliases.
 * The first alias is the preferred display name. Alias matches are token bounded.
 * Do not add generic words like 'monthly', 'service', 'cloud' as aliases.
 */
const BRAND_DATA = `
netflix|netflix.com|Netflix;Netflix.com;Netflix Premium
spotify|spotify.com|Spotify;Spotify Premium;Spotify USA;Spotify Family
apple|apple.com|Apple;Apple Services;Apple.com/bill;Apple Com Bill;Apple One;Apple Subscription;Apple Fitness Plus
applemusic|music.apple.com|Apple Music;AppleMusic
appletv|tv.apple.com|Apple TV;Apple TV Plus;AppleTV+
icloud|icloud.com|iCloud;iCloud Plus;iCloud+
youtube|youtube.com|YouTube;YouTube Premium;YouTube Red;YouTube TV
youtubemusic|music.youtube.com|YouTube Music;YT Music
disneyplus|disneyplus.com|Disney Plus;Disney+;DisneyPlus;Disney Streaming
hulu|hulu.com|Hulu;Hulu Live;Hulu Plus
max|max.com|Max;HBO Max;HBO Go;HBOMAX;Warner Bros Discovery
paramountplus|paramountplus.com|Paramount Plus;Paramount+;Paramountplus
peacock|peacocktv.com|Peacock;Peacock TV;Peacock Premium
amazonprime|amazon.com|Amazon Prime;Amazon Prime Membership;Prime Membership
primevideo|primevideo.com|Prime Video;Amazon Prime Video
amazonmusic|music.amazon.com|Amazon Music;Amazon Music Unlimited
amazon|amazon.com|Amazon;Amazon.com
amazonkindle|amazon.com|Kindle;Kindle Unlimited;Amazon Kindle
amazonaws|aws.amazon.com|Amazon Web Services;AWS;Amazon AWS
audible|audible.com|Audible;Audible.com;Audible Plus
crunchyroll|crunchyroll.com|Crunchyroll;Crunchyroll Premium
espn|espn.com|ESPN;ESPN Plus;ESPN+
dazn|dazn.com|DAZN;DAZN Plus
fubo|fubo.tv|Fubo;Fubo TV;FuboTV
sling|sling.com|Sling;Sling TV
roku|roku.com|Roku;Roku Channel
vimeo|vimeo.com|Vimeo;Vimeo Pro
plex|plex.tv|Plex;Plex Pass
twitch|twitch.tv|Twitch;Twitch Turbo;Twitch Sub
patreon|patreon.com|Patreon;Patreon Membership
nebula|nebula.tv|Nebula;Nebula Streaming
mubi|mubi.com|MUBI;Mubi Go
criterion|criterion.com|Criterion;Criterion Channel
discoveryplus|discoveryplus.com|Discovery Plus;Discovery+
britbox|britbox.com|BritBox
shudder|shudder.com|Shudder
starz|starz.com|Starz;STARZ Play
showtime|showtime.com|Showtime;Paramount Showtime
amc|amcplus.com|AMC;AMC+
curiositystream|curiositystream.com|CuriosityStream
kanopy|kanopy.com|Kanopy
soundcloud|soundcloud.com|SoundCloud;SoundCloud Go
pandora|pandora.com|Pandora;Pandora Premium
deezer|deezer.com|Deezer;Deezer Premium
tidal|tidal.com|Tidal;Tidal Music
bandcamp|bandcamp.com|Bandcamp
shazam|shazam.com|Shazam
napster|napster.com|Napster
lastdotfm|last.fm|Last.fm;Last FM
openai|chatgpt.com|ChatGPT;ChatGPT Plus;ChatGPT Pro;OpenAI;OpenAI API;ChatGPT Subscription
anthropic|claude.ai|Claude;Claude Pro;Claude AI;Anthropic;Claude Max
google|google.com|Google;Google One;Google Storage;Google Workspace;Google Play;Google Play Store
gemini|gemini.google.com|Gemini;Gemini Advanced;Google Gemini;Google AI Pro
perplexity|perplexity.ai|Perplexity;Perplexity Pro
midjourney|midjourney.com|Midjourney;Midjourney AI
runway|runwayml.com|Runway;Runway ML;Runway AI
elevenlabs|elevenlabs.io|ElevenLabs;Eleven Labs
cursor|cursor.com|Cursor;Cursor AI
replit|replit.com|Replit;Replit Core
huggingface|huggingface.co|Hugging Face;HuggingFace
notion|notion.so|Notion;Notion AI;Notion Plus
microsoft|microsoft.com|Microsoft;Microsoft 365;MSFT 365;Office 365;M365;Microsoft Copilot;Copilot Pro
microsoftteams|teams.microsoft.com|Microsoft Teams;MS Teams
microsoftonedrive|onedrive.live.com|OneDrive;Microsoft OneDrive
microsoftoutlook|outlook.com|Outlook;Outlook Premium
microsoftazure|azure.microsoft.com|Azure;Microsoft Azure
adobe|adobe.com|Adobe;Adobe Creative Cloud;Adobe CC;Creative Cloud;Adobe All Apps;Adobe Acrobat
adobephotoshop|adobe.com|Photoshop;Adobe Photoshop
adobeillustrator|adobe.com|Illustrator;Adobe Illustrator
adobepremierepro|adobe.com|Premiere Pro;Adobe Premiere
adobelightroom|adobe.com|Lightroom;Adobe Lightroom
adobeaftereffects|adobe.com|After Effects;Adobe After Effects
canva|canva.com|Canva;Canva Pro;Canva Teams
figma|figma.com|Figma;Figma Professional;Figma Design
framer|framer.com|Framer;Framer Pro
sketch|sketch.com|Sketch;Sketch App
invision|invisionapp.com|InVision
pixlr|pixlr.com|Pixlr
capcut|capcut.com|CapCut;CapCut Pro
filmora|filmora.wondershare.com|Filmora;Wondershare Filmora
wondershare|wondershare.com|Wondershare
blackmagicdesign|blackmagicdesign.com|DaVinci Resolve;Blackmagic Design
freepik|freepik.com|Freepik;Freepik Premium
shutterstock|shutterstock.com|Shutterstock;Shutterstock Subscription
adobestock|stock.adobe.com|Adobe Stock
unsplash|unsplash.com|Unsplash;Unsplash Plus
gettyimages|gettyimages.com|Getty Images;Getty
istock|istockphoto.com|iStock;iStockphoto
envato|envato.com|Envato;Envato Elements
creativecloud|adobe.com|Creative Cloud Photography
flaticon|flaticon.com|Flaticon;Flaticon Premium
notion|notion.so|Notion Calendar;Notion Subscription
slack|slack.com|Slack;Slack Pro;Slack Business
zoom|zoom.us|Zoom;Zoom One;Zoom Pro
teamspeak|teamspeak.com|TeamSpeak
discord|discord.com|Discord;Discord Nitro;Discord Nitro Basic
telegram|telegram.org|Telegram;Telegram Premium
signal|signal.org|Signal;Signal Messenger
whatsapp|whatsapp.com|WhatsApp;WhatsApp Business
skype|skype.com|Skype
webex|webex.com|Webex;Cisco Webex
googlemeet|meet.google.com|Google Meet
loom|loom.com|Loom;Loom Business
riverside|riverside.fm|Riverside;Riverside FM
streamyard|streamyard.com|StreamYard
dropbox|dropbox.com|Dropbox;Dropbox Plus;Dropbox Pro;Dropbox Business
box|box.com|Box;Box.com;Box Business
googledrive|drive.google.com|Google Drive;Drive Storage
pcloud|pcloud.com|pCloud
mega|mega.nz|MEGA;MEGA Pro;Mega.nz
sync|sync.com|Sync.com;Sync Cloud
backblaze|backblaze.com|Backblaze;Backblaze B2
idrive|idrive.com|IDrive
protondrive|proton.me|Proton Drive
protonmail|proton.me|Proton;Proton Mail;Proton Unlimited
fastmail|fastmail.com|Fastmail
hey|hey.com|HEY Email
superhuman|superhuman.com|Superhuman
1password|1password.com|1Password;1Password Families
bitwarden|bitwarden.com|Bitwarden;Bitwarden Premium
lastpass|lastpass.com|LastPass;LastPass Premium
dashlane|dashlane.com|Dashlane;Dashlane Premium
keeper|keepersecurity.com|Keeper;Keeper Security
nordvpn|nordvpn.com|NordVPN;Nord VPN;Nord Security
nordpass|nordpass.com|NordPass
expressvpn|expressvpn.com|ExpressVPN;Express VPN
surfshark|surfshark.com|Surfshark;Surfshark VPN
protonvpn|protonvpn.com|Proton VPN;ProtonVPN
cyberghost|cyberghostvpn.com|CyberGhost;CyberGhost VPN
privateinternetaccess|privateinternetaccess.com|Private Internet Access;PIA VPN
mullvad|mullvad.net|Mullvad;Mullvad VPN
windscribe|windscribe.com|Windscribe
malwarebytes|malwarebytes.com|Malwarebytes;Malwarebytes Premium
norton|norton.com|Norton;Norton 360
mcafee|mcafee.com|McAfee;McAfee Total Protection
avast|avast.com|Avast;Avast One
avg|avg.com|AVG;AVG Antivirus
bitdefender|bitdefender.com|Bitdefender;Bitdefender Total Security
kaspersky|kaspersky.com|Kaspersky
eset|eset.com|ESET;ESET Security
trendmicro|trendmicro.com|Trend Micro
cloudflare|cloudflare.com|Cloudflare;Cloudflare Pro;Cloudflare Workers
vercel|vercel.com|Vercel;Vercel Pro
netlify|netlify.com|Netlify;Netlify Pro
railway|railway.com|Railway;Railway Hosting
render|render.com|Render;Render Hosting
flydotio|fly.io|Fly.io;Fly.io Hosting
digitalocean|digitalocean.com|DigitalOcean;Digital Ocean;DO Hosting
linode|linode.com|Linode;Akamai Cloud
heroku|heroku.com|Heroku;Heroku Dynos
supabase|supabase.com|Supabase;Supabase Pro
firebase|firebase.google.com|Firebase;Firebase Blaze
planetscale|planetscale.com|PlanetScale
mongodb|mongodb.com|MongoDB;MongoDB Atlas
neon|neon.tech|Neon;Neon Postgres
upstash|upstash.com|Upstash
redis|redis.io|Redis;Redis Cloud
sentry|sentry.io|Sentry;Sentry.io
datadog|datadoghq.com|Datadog
newrelic|newrelic.com|New Relic
posthog|posthog.com|PostHog
mixpanel|mixpanel.com|Mixpanel
amplitude|amplitude.com|Amplitude
segment|segment.com|Segment;Twilio Segment
stripe|stripe.com|Stripe;Stripe Billing
paypal|paypal.com|PayPal;PayPal Subscription
square|squareup.com|Square;Square Subscription
shopify|shopify.com|Shopify;Shopify Basic;Shopify Plus
bigcommerce|bigcommerce.com|BigCommerce
woocommerce|woocommerce.com|WooCommerce
wix|wix.com|Wix;Wix Premium
squarespace|squarespace.com|Squarespace;Squarespace Business
wordpress|wordpress.com|WordPress;WordPress.com
webflow|webflow.com|Webflow;Webflow CMS
godaddy|godaddy.com|GoDaddy;Go Daddy
namecheap|namecheap.com|Namecheap
hostinger|hostinger.com|Hostinger
bluehost|bluehost.com|Bluehost
dreamhost|dreamhost.com|DreamHost
hostgator|hostgator.com|HostGator
ionos|ionos.com|IONOS;1&1 IONOS
wpengine|wpengine.com|WP Engine
kinsta|kinsta.com|Kinsta
siteground|siteground.com|SiteGround
cloudways|cloudways.com|Cloudways
mailchimp|mailchimp.com|Mailchimp;MailChimp Essentials
convertkit|kit.com|ConvertKit;Kit Email
beehiiv|beehiiv.com|Beehiiv;Beehiiv Grow
substack|substack.com|Substack;Substack Pro
medium|medium.com|Medium;Medium Membership
patreon|patreon.com|Patreon Memberships
buttondown|buttondown.email|Buttondown
constantcontact|constantcontact.com|Constant Contact
sendgrid|sendgrid.com|SendGrid
mailgun|mailgun.com|Mailgun
postmark|postmarkapp.com|Postmark
klaviyo|klaviyo.com|Klaviyo
activecampaign|activecampaign.com|ActiveCampaign
hubspot|hubspot.com|HubSpot;HubSpot Starter
salesforce|salesforce.com|Salesforce;Salesforce CRM
pipedrive|pipedrive.com|Pipedrive
zoho|zoho.com|Zoho;Zoho One;Zoho CRM
freshworks|freshworks.com|Freshworks;Freshdesk
zendesk|zendesk.com|Zendesk;Zendesk Suite
intercom|intercom.com|Intercom
helpscout|helpscout.com|Help Scout
crisp|crisp.chat|Crisp Chat
front|front.com|Front
calendly|calendly.com|Calendly;Calendly Pro
acuityscheduling|acuityscheduling.com|Acuity Scheduling
typeform|typeform.com|Typeform
surveymonkey|surveymonkey.com|SurveyMonkey
formstack|formstack.com|Formstack
jotform|jotform.com|Jotform
zapier|zapier.com|Zapier;Zapier Professional
make|make.com|Make.com;Make Automation;Integromat
ifttt|ifttt.com|IFTTT;IFTTT Pro
airtable|airtable.com|Airtable;Airtable Plus
mondaydotcom|monday.com|Monday.com;Monday Work Management
asana|asana.com|Asana;Asana Premium
trello|trello.com|Trello;Trello Premium
clickup|clickup.com|ClickUp;ClickUp Unlimited
linear|linear.app|Linear;Linear Business
jira|atlassian.com|Jira;Jira Software;Atlassian Jira
confluence|atlassian.com|Confluence
atlassian|atlassian.com|Atlassian
basecamp|basecamp.com|Basecamp
teamwork|teamwork.com|Teamwork
wrike|wrike.com|Wrike
smartsheet|smartsheet.com|Smartsheet
miro|miro.com|Miro;Miro Starter
lucid|lucid.co|Lucidchart;Lucidspark;Lucid
figjam|figma.com|FigJam
todoist|todoist.com|Todoist;Todoist Pro
ticktick|ticktick.com|TickTick;TickTick Premium
anydo|any.do|Any.do;Anydo
things|culturedcode.com|Things;Things 3
omnifocus|omnigroup.com|OmniFocus
evernote|evernote.com|Evernote;Evernote Personal
obsidian|obsidian.md|Obsidian;Obsidian Sync
readwise|readwise.io|Readwise;Readwise Reader
pocket|getpocket.com|Pocket;Pocket Premium
instapaper|instapaper.com|Instapaper
raindropdotio|raindrop.io|Raindrop.io;Raindrop Pro
feedly|feedly.com|Feedly;Feedly Pro
inoreader|inoreader.com|Inoreader
github|github.com|GitHub;GitHub Copilot;GitHub Pro
gitlab|gitlab.com|GitLab;GitLab Premium
bitbucket|bitbucket.org|Bitbucket
jetbrains|jetbrains.com|JetBrains;JetBrains All Products;IntelliJ IDEA
visualstudiocode|code.visualstudio.com|VS Code;Visual Studio Code
visualstudio|visualstudio.microsoft.com|Visual Studio;Visual Studio Professional
docker|docker.com|Docker;Docker Hub;Docker Pro
postman|postman.com|Postman;Postman Pro
insomnia|insomnia.rest|Insomnia;Insomnia API
unity|unity.com|Unity;Unity Pro
unrealengine|unrealengine.com|Unreal Engine;Unreal Engine License
godotengine|godotengine.org|Godot;Godot Engine
steam|store.steampowered.com|Steam;Steam Subscription
xbox|xbox.com|Xbox;Xbox Game Pass;Game Pass Ultimate
playstation|playstation.com|PlayStation;PlayStation Plus;PS Plus
nintendoswitch|nintendo.com|Nintendo;Nintendo Switch Online
nvidia|nvidia.com|NVIDIA;GeForce NOW;NVIDIA GeForce Now
epicgames|epicgames.com|Epic Games;Epic Games Store
roblox|roblox.com|Roblox;Roblox Premium
minecraft|minecraft.net|Minecraft;Minecraft Realms
electronicarts|ea.com|EA;EA Play;Electronic Arts
ubisoft|ubisoft.com|Ubisoft;Ubisoft+
riotgames|riotgames.com|Riot Games;League of Legends Pass
blizzard|blizzard.com|Blizzard;Battle.net;World of Warcraft
humblebundle|humblebundle.com|Humble Bundle;Humble Choice
ign|ign.com|IGN;IGN Plus
linkedin|linkedin.com|LinkedIn;LinkedIn Premium;LinkedIn Learning
indeed|indeed.com|Indeed;Indeed Premium
glassdoor|glassdoor.com|Glassdoor
coursera|coursera.org|Coursera;Coursera Plus
udemy|udemy.com|Udemy;Udemy Business
skillshare|skillshare.com|Skillshare;Skillshare Premium
masterclass|masterclass.com|MasterClass
brilliant|brilliant.org|Brilliant;Brilliant Premium
duolingo|duolingo.com|Duolingo;Duolingo Plus;Super Duolingo;Duolingo Max
babbel|babbel.com|Babbel;Babbel Live
busuu|busuu.com|Busuu
rosettastone|rosettastone.com|Rosetta Stone
memrise|memrise.com|Memrise
quizlet|quizlet.com|Quizlet;Quizlet Plus
chegg|chegg.com|Chegg;Chegg Study
khanacademy|khanacademy.org|Khan Academy
codecademy|codecademy.com|Codecademy;Codecademy Pro
datacamp|datacamp.com|DataCamp;DataCamp Premium
pluralsight|pluralsight.com|Pluralsight
udacity|udacity.com|Udacity
edx|edx.org|edX;edX Verified
scrimba|scrimba.com|Scrimba
frontendmasters|frontendmasters.com|Frontend Masters
freecodecamp|freecodecamp.org|freeCodeCamp
manning|manning.com|Manning
oreilly|oreilly.com|O'Reilly Learning;O'Reilly Media
headspace|headspace.com|Headspace;Headspace Plus
calm|calm.com|Calm;Calm Premium
strava|strava.com|Strava;Strava Premium
fitbit|fitbit.com|Fitbit;Fitbit Premium
garmin|garmin.com|Garmin;Garmin Connect+
myfitnesspal|myfitnesspal.com|MyFitnessPal;MyFitnessPal Premium
peloton|onepeloton.com|Peloton;Peloton App
whoop|whoop.com|Whoop;WHOOP Membership
noom|noom.com|Noom;Noom Weight
betterhelp|betterhelp.com|BetterHelp;Better Help
talkspace|talkspace.com|Talkspace
classpass|classpass.com|ClassPass
equinox|equinox.com|Equinox;Equinox Plus
planetfitness|planetfitness.com|Planet Fitness;PF Black Card
anytimefitness|anytimefitness.com|Anytime Fitness
orangetheory|orangetheory.com|Orangetheory;Orange Theory
goldsgym|goldsgym.com|Gold's Gym;Golds Gym
instacart|instacart.com|Instacart;Instacart+
doordash|doordash.com|DoorDash;DashPass;Doordash Pass
ubereats|ubereats.com|Uber Eats;Uber One
uber|uber.com|Uber;Uber Pass
lyft|lyft.com|Lyft;Lyft Pink
grubhub|grubhub.com|Grubhub;Grubhub+
postmates|postmates.com|Postmates
walmart|walmart.com|Walmart;Walmart+;Walmart Plus
costco|costco.com|Costco;Costco Membership
samsclub|samsclub.com|Sam's Club;Sams Club
kroger|kroger.com|Kroger;Kroger Boost
target|target.com|Target;Target Circle 360
hellofresh|hellofresh.com|HelloFresh;Hello Fresh
blueapron|blueapron.com|Blue Apron
factor|factor75.com|Factor;Factor75;Factor Meals
gousto|gousto.co.uk|Gousto
freshly|freshly.com|Freshly
chewy|chewy.com|Chewy;Chewy Autoship
barkbox|barkbox.com|BarkBox
petco|petco.com|Petco;Petco Vital Care
petsmart|petsmart.com|PetSmart;PetSmart Treats
newyorktimes|nytimes.com|New York Times;The New York Times;NYTimes;NYT Subscription
wallstreetjournal|wsj.com|Wall Street Journal;WSJ;WSJ Digital
washingtonpost|washingtonpost.com|Washington Post;The Washington Post
theeconomist|economist.com|The Economist;Economist Subscription
bloomberg|bloomberg.com|Bloomberg;Bloomberg Digital
financialtimes|ft.com|Financial Times;FT Digital
reuters|reuters.com|Reuters
cnn|cnn.com|CNN;CNN Plus
bbc|bbc.com|BBC;BBC News
theguardian|theguardian.com|The Guardian;Guardian Digital
usatoday|usatoday.com|USA Today
forbes|forbes.com|Forbes
wired|wired.com|Wired;Wired Magazine
techcrunch|techcrunch.com|TechCrunch
thenewyorker|newyorker.com|The New Yorker;New Yorker
time|time.com|TIME;TIME Magazine
nationalgeographic|nationalgeographic.com|National Geographic;Nat Geo
substack|substack.com|Substack Newsletter
medium|medium.com|Medium Member
`; 

export type BrandHint = { slug: string; domain: string; label: string };
const brandMap = new Map<string, BrandHint>();
const brandNames: Array<[string, BrandHint]> = [];

export function normalizeSubscriptionMerchant(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
for (const raw of BRAND_DATA.split("\n")) {
  const line = raw.trim();
  if (!line) continue;
  const [slug, domain, aliasText] = line.split("|");
  if (!slug || !domain || !aliasText) continue;
  const aliases = aliasText.split(";").map((s) => s.trim()).filter(Boolean);
  const brand: BrandHint = {slug: slug.replace(/[^a-z0-9]/g, ""), domain, label: aliases[0]};
  for (const alias of aliases) {
    const normalized = normalizeSubscriptionMerchant(alias);
    if (!normalized) continue;
    brandMap.set(normalized, brand);
    brandNames.push([normalized, brand]);
  }
}
// Longer aliases are tested first; 'Google One' must win over 'Google'.
brandNames.sort((a, b) => b[0].length - a[0].length);

const CHARGE_PREFIX = /^(?:pos |purchase |debit |card |recurring |payment |online |subscription |paypal |tst |sq |pp |checkcard |visa |mastercard )+/;
const GENERIC_NAMES = new Set(["subscription", "monthly", "payment", "service", "membership", "recurring", "bank", "rent", "insurance", "utilities", "unknown", "other"]);
const DOMAIN_IN_NAME = /(?:^|\s|\/)(?:https?:\/\/)?(?:www\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|io|co|ai|app|dev|tv|fm|me|so|gg|edu|gov|uk|us|in|au|ca|pro|online|store|cloud|tech|music|xyz)\b/i;

/**
 * Only brand hints / domains are returned, not user financial data. Unknown
 * recognizable one-word brands can use the Simple Icons catalog automatically.
 * A missing CDN icon falls back to the letter tile in the UI.
 */
export function resolveSubscriptionBrand(merchant: string): BrandHint | null {
  const normalized = normalizeSubscriptionMerchant(merchant);
  if (!normalized) return null;
  const exact = brandMap.get(normalized);
  if (exact) return exact;
  const cleaned = normalized.replace(CHARGE_PREFIX, "");
  if (cleaned !== normalized) {
    const prefixed = brandMap.get(cleaned);
    if (prefixed) return prefixed;
  }
  for (const [alias, brand] of brandNames) {
    if (alias.length < 5) continue; // short aliases are exact-only
    if (cleaned === alias || cleaned.startsWith(`${alias} `)) return brand;
    if (cleaned.includes(` ${alias} `) || cleaned.endsWith(` ${alias}`)) return brand;
  }
  const domainMatch = merchant.toLowerCase().match(DOMAIN_IN_NAME);
  if (domainMatch) {
    const domain = domainMatch[0].trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
    const first = domain.split(".")[0];
    return {slug: first.replace(/[^a-z0-9]/g,""),domain,label:domain};
  }
  // Support new entries in Simple Icons without a code update, but only when
  // the input is a plausible brand name, not a generic billing description.
  const words = cleaned.split(" ");
  if (words.length <= 3 && cleaned.length >= 4 && cleaned.length <= 35 && !words.some(w=>GENERIC_NAMES.has(w))) {
    return {slug: cleaned.replace(/\s/g,""), domain:"", label:merchant};
  }
  return null;
}

export const SUPPORTED_SUBSCRIPTION_ALIASES = brandMap.size;
