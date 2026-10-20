import json
import re
from pathlib import Path
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from googleapiclient.discovery import build
from googleapiclient.http import MediaInMemoryUpload
from googleapiclient.errors import HttpError

ROOT = Path(__file__).resolve().parent.parent
SCOPES = ["https://www.googleapis.com/auth/drive"]
NAME = "transactions.json"

class DriveStore:
    def __init__(self, folder_id):
        if not re.fullmatch(r"[A-Za-z0-9_-]{10,}", folder_id or ""):
            raise ValueError("Invalid Drive folder ID")
        self.folder_id = folder_id
        token_path = ROOT / ".auth" / "token.json"
        if not token_path.exists():
            raise RuntimeError("Run python backend/authorize.py first")
        creds = Credentials.from_authorized_user_file(str(token_path), SCOPES)
        if not creds.valid and creds.expired and creds.refresh_token:
            creds.refresh(Request())
            token_path.write_text(creds.to_json(), encoding="utf-8")
        if not creds.valid:
            raise RuntimeError("Google OAuth authorization expired; reauthorize")
        self.api = build("drive", "v3", credentials=creds, cache_discovery=False)
        meta = self.api.files().get(fileId=folder_id, fields="id,name,mimeType,trashed").execute()
        if meta["mimeType"] != "application/vnd.google-apps.folder" or meta.get("trashed"):
            raise ValueError("Configured ID is not an accessible Drive folder")
        self.folder_name = meta["name"]

    def locate(self):
        query = f"'{self.folder_id}' in parents and name = '{NAME}' and trashed = false"
        result = self.api.files().list(q=query, fields="files(id,name,version)", page_size=100).execute()["files"]
        if len(result) > 1:
            raise RuntimeError("Duplicate transactions.json files found; refusing ambiguous write")
        return result[0] if result else None

    def read(self):
        file = self.locate()
        if not file:
            return {"schema_version":1, "transactions":[]}, None
        content = self.api.files().get_media(fileId=file["id"]).execute()
        doc = json.loads(content.decode("utf-8"))
        if doc.get("schema_version") != 1 or not isinstance(doc.get("transactions"), list):
            raise ValueError("Drive JSON schema invalid; no changes made")
        return doc, file

    def write(self, document, expected):
        current = self.locate()
        if expected is None and current is not None:
            raise RuntimeError("Drive file appeared while saving; sync and retry")
        if expected is not None and (current is None or current["id"] != expected["id"] or str(current["version"]) != str(expected["version"])):
            raise RuntimeError("Drive file changed on another device; sync and retry")
        payload = json.dumps(document, separators=(",",":"), ensure_ascii=False).encode("utf-8")
        media = MediaInMemoryUpload(payload, mimetype="application/json", resumable=False)
        if current:
            result = self.api.files().update(fileId=current["id"], media_body=media, fields="id,version").execute()
        else:
            result = self.api.files().create(body={"name":NAME,"parents":[self.folder_id],"mimeType":"application/json"},media_body=media,fields="id,version").execute()
        verify = self.api.files().get_media(fileId=result["id"]).execute()
        if verify != payload:
            raise RuntimeError("Drive verification failed")
        return result
