from pathlib import Path
from google_auth_oauthlib.flow import InstalledAppFlow

ROOT = Path(__file__).resolve().parent.parent
AUTH = ROOT / ".auth"
AUTH.mkdir(exist_ok=True)
SCOPES = ["https://www.googleapis.com/auth/drive"]
flow = InstalledAppFlow.from_client_secrets_file(str(AUTH / "client_secret.json"), SCOPES)
credentials = flow.run_local_server(port=0)
(AUTH / "token.json").write_text(credentials.to_json(), encoding="utf-8")
print("Google authorization completed. OAuth credentials saved locally for development.")
